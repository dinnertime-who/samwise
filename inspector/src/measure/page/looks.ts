import type { PageKit, RawLooks } from "../raw.ts";

/** 글자 밖의 모양과 상자를 읽는다. */
export function readLooks(elements: Element[]): RawLooks[] {
  const { srgb, parentOf, toDocument } = window.__samwiseKit as PageKit;

  function contains(outer: Element, inner: Element | null): boolean {
    for (let el = inner; el; el = parentOf(el)) {
      if (el === outer) return true;
    }
    return false;
  }

  function shadows(value: string): RawLooks["shadows"] {
    if (value === "none") return [];
    return value.split(/,(?![^(]*\))/).map((part) => {
      const color = part.match(/[a-z-]+\([^)]*\)|#[0-9a-f]+/i)?.[0] ?? "";
      const rest = part.replace(color, "");
      return {
        color: srgb(color),
        lengths: (rest.match(/-?[\d.]+(e[+-]?\d+)?px/g) ?? []).map((length) =>
          Number.parseFloat(length),
        ),
        inset: rest.includes("inset"),
      };
    });
  }

  function ownFilters(style: CSSStyleDeclaration): string[] {
    return [style.filter, style.backdropFilter].filter(
      (value) => value && value !== "none",
    );
  }

  function ownTransforms(style: CSSStyleDeclaration): string[] {
    const parts = [
      ["matrix", style.transform],
      ["translate", style.translate],
      ["scale", style.scale],
      ["rotate", style.rotate],
    ] as const;
    return parts.flatMap(([name, value]) =>
      value && value !== "none" ? [`${name} ${value}`] : [],
    );
  }

  function effects(el: Element) {
    let opacity = 1;
    const filters: string[] = [];
    const transforms: string[] = [];
    for (let at: Element | null = el; at; at = parentOf(at)) {
      const style = getComputedStyle(at);
      opacity *= Number(style.opacity);
      filters.push(...ownFilters(style));
      transforms.push(...ownTransforms(style));
    }
    return { opacity, filters, transforms };
  }

  const transparent = (color: string) => / \/ 0\)$/.test(srgb(color));

  /** 배경, 배경 그림, 테두리, 그림자를 칠하는지 */
  function paints(style: CSSStyleDeclaration): boolean {
    const sides = ["Top", "Right", "Bottom", "Left"] as const;
    return (
      !transparent(style.backgroundColor) ||
      style.backgroundImage !== "none" ||
      sides.some(
        (side) =>
          Number.parseFloat(style[`border${side}Width`]) > 0 &&
          style[`border${side}Style`] !== "none" &&
          !transparent(style[`border${side}Color`]),
      ) ||
      shadows(style.boxShadow).some(({ color }) => !/ \/ 0\)$/.test(color))
    );
  }

  function hasPseudo(el: Element): boolean {
    return ["::before", "::after"].some((pseudo) => {
      const style = getComputedStyle(el, pseudo);
      return (
        !["none", "normal"].includes(style.content) &&
        style.display !== "none" &&
        (!/^"\s*"$/.test(style.content) || paints(style))
      );
    });
  }

  function hitAt(x: number, y: number): Element | null {
    let hit = document.elementFromPoint(x, y);
    while (hit?.shadowRoot) {
      const inner = hit.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === hit) break;
      hit = inner;
    }
    return hit;
  }

  /** 눈에 보이는 자리. 칠하는 것이 없으면 안에 그려진 것의 자리다. */
  function shownRect(el: Element): DOMRect | undefined {
    if (!paints(getComputedStyle(el))) {
      const inside = document.createRange();
      inside.selectNodeContents(el);
      const [first] = inside.getClientRects();
      if (first) return first;
    }
    return el.getClientRects()[0];
  }

  /** 가운데와 네 변 안쪽의 점에 다른 요소가 있으면 가려진 것이다. 화면 밖이면 null. */
  function covered(el: Element): boolean | null {
    const rect = shownRect(el);
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const inset = Math.min(3, rect.width / 2, rect.height / 2);
    const midX = rect.left + rect.width / 2;
    const midY = rect.top + rect.height / 2;
    const onScreen = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    if (!onScreen(midX, midY)) return null;
    const points = [
      [midX, midY],
      [rect.left + inset, midY],
      [rect.right - inset, midY],
      [midX, rect.top + inset],
      [midX, rect.bottom - inset],
    ] as const;
    const styled = el as HTMLElement;
    const before = styled.style.pointerEvents;
    // 누름을 받지 않는 요소는 잠시 받게 해야 그 자리에서 찾아진다.
    const passThrough = getComputedStyle(el).pointerEvents === "none";
    if (passThrough) styled.style.pointerEvents = "auto";
    const result = points.some(
      ([x, y]) => onScreen(x, y) && !contains(el, hitAt(x, y)),
    );
    if (passThrough) styled.style.pointerEvents = before;
    return result;
  }

  function layers(el: Element): string[] | null {
    const colors: string[] = [];
    for (let at: Element | null = el; at; at = parentOf(at)) {
      const style = getComputedStyle(at);
      if (style.backgroundImage !== "none") return null;
      const color = srgb(style.backgroundColor);
      colors.push(color);
      if (!color.includes("/")) break;
    }
    return colors;
  }

  function read(element: Element): RawLooks {
    const style = getComputedStyle(element);
    const sides = ["Top", "Right", "Bottom", "Left"] as const;
    const corners = [
      "TopLeft",
      "TopRight",
      "BottomRight",
      "BottomLeft",
    ] as const;
    return {
      box: toDocument(element.getBoundingClientRect()),
      background: srgb(style.backgroundColor),
      layers: layers(element),
      borders: sides.map((side) => ({
        width: style[`border${side}Width`],
        style: style[`border${side}Style`],
        color: srgb(style[`border${side}Color`]),
      })),
      radius: corners.map((corner) => style[`border${corner}Radius`]),
      shadows: shadows(style.boxShadow),
      ...effects(element),
      pseudoElement: hasPseudo(element),
      covered: covered(element),
    };
  }

  return elements.map(read);
}
