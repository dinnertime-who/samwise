import type {
  PageKit,
  RawBox,
  RawStyle,
  RawText,
  RawTextReading,
  ReadTarget,
} from "../raw.ts";

/** 요소의 글자를 읽고, 글꼴을 물을 요소를 `window.__samwiseProbe`에 남긴다. */
export function readTexts(targets: ReadTarget[]): RawTextReading[] {
  const { srgb, parentOf, toDocument } = window.__samwiseKit as PageKit;
  const probes: Element[] = [];

  function union(rects: DOMRect[]): DOMRect | null {
    if (rects.length === 0) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const right = Math.max(...rects.map((r) => r.right));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
  }

  function textNodes(el: Element): Text[] {
    const found: Text[] = [];
    const visit = (node: Node) => {
      if (node instanceof Text && node.data.trim()) found.push(node);
      if (node instanceof Element) {
        if (getComputedStyle(node).display === "none") return;
        node.shadowRoot?.childNodes.forEach(visit);
      }
      node.childNodes.forEach(visit);
    };
    visit(el);
    return found.filter(
      (text) =>
        text.parentElement &&
        getComputedStyle(text.parentElement).visibility === "visible",
    );
  }

  /** 넘친 글자를 숨기는 조상의 안쪽 영역. 숨기지 않는 축은 끝이 없다. */
  function clipArea(owner: Element) {
    const area = {
      left: -Infinity,
      top: -Infinity,
      right: Infinity,
      bottom: Infinity,
    };
    const hides = (overflow: string) => ["hidden", "clip"].includes(overflow);
    for (let el: Element | null = owner; el; el = parentOf(el)) {
      const style = getComputedStyle(el);
      if (el === document.body || el === document.documentElement) break;
      const outer = el.getBoundingClientRect();
      if (hides(style.overflowX)) {
        const left = outer.left + el.clientLeft;
        area.left = Math.max(area.left, left);
        area.right = Math.min(area.right, left + el.clientWidth);
      }
      if (hides(style.overflowY)) {
        const top = outer.top + el.clientTop;
        area.top = Math.max(area.top, top);
        area.bottom = Math.min(area.bottom, top + el.clientHeight);
      }
    }
    return area;
  }

  /** 글자 조각 가운데 보이는 부분과, 잘린 것이 있는지. */
  function clip(owner: Element, rects: DOMRect[]) {
    const area = clipArea(owner);
    let truncated = false;
    const shown = rects.flatMap((r) => {
      const middle = r.top + r.height / 2;
      const hidden = middle < area.top || middle > area.bottom;
      const wide = r.left < area.left - 0.5 || r.right > area.right + 0.5;
      truncated ||= hidden || wide;
      const left = Math.max(r.left, area.left);
      const width = Math.min(r.right, area.right) - left;
      if (hidden || width <= 0) return [];
      return [new DOMRect(left, r.top, width, r.height)];
    });
    return { shown, truncated };
  }

  /** 밑줄은 상속되지 않지만 조상의 것이 안쪽 글자에도 그려진다. */
  function underlined(owner: Element): boolean {
    for (let el: Element | null = owner; el; el = parentOf(el)) {
      const style = getComputedStyle(el);
      if (style.textDecorationLine.includes("underline")) return true;
      const detached =
        style.display.startsWith("inline-") ||
        ["absolute", "fixed"].includes(style.position) ||
        style.float !== "none";
      if (detached) return false;
    }
    return false;
  }

  function textStyle(el: Element, color: string): RawStyle {
    const style = getComputedStyle(el);
    return {
      color: srgb(color),
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      underline: underlined(el),
    };
  }

  function normalized(content: string): string {
    return content.replace(/\s+/g, " ").trim();
  }

  function domText(el: Element): { text: RawText; owners: Element[] } {
    const nodes = textNodes(el);
    const owners = [...new Set(nodes.map((node) => node.parentElement ?? el))];
    const rects: DOMRect[] = [];
    let truncated = false;
    for (const node of nodes) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const own = [...range.getClientRects()].filter((r) => r.width > 0);
      const visible = clip(node.parentElement ?? el, own);
      rects.push(...visible.shown);
      truncated ||= visible.truncated;
    }
    const owner = owners[0] ?? el;
    const box = union(rects);
    // 화면에 보이는 대로 읽어야 하므로 `text-transform`과 숨긴 글자를 반영하는 값을 쓴다.
    // biome-ignore lint/performance/useDomNodeTextContent: 보이는 글자를 읽는다
    const content = el instanceof HTMLElement ? el.innerText : el.textContent;
    const text: RawText = {
      ...textStyle(owner, getComputedStyle(owner).webkitTextFillColor),
      source: "dom",
      content: normalized(content ?? ""),
      box: box && toDocument(box),
      truncated,
    };
    return { text, owners };
  }

  type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

  function isField(el: Element): el is Field {
    return (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    );
  }

  const isPassword = (el: Element) =>
    el instanceof HTMLInputElement && el.type === "password";

  const isButtonInput = (el: Element) =>
    el instanceof HTMLInputElement &&
    ["button", "submit", "reset"].includes(el.type);

  function contentBox(el: Element): RawBox {
    const style = getComputedStyle(el);
    const outer = el.getBoundingClientRect();
    const px = (value: string) => Number.parseFloat(value) || 0;
    const left = el.clientLeft + px(style.paddingLeft);
    const top = el.clientTop + px(style.paddingTop);
    const inner = new DOMRect(
      outer.x + left,
      outer.y + top,
      el.clientWidth - px(style.paddingLeft) - px(style.paddingRight),
      el.clientHeight - px(style.paddingTop) - px(style.paddingBottom),
    );
    return toDocument(inner);
  }

  function placeholderColor(el: Element): string {
    const style = getComputedStyle(el, "::placeholder");
    const color = srgb(style.color);
    const opacity = Number(style.opacity);
    if (opacity >= 1) return color;
    return srgb(`rgb(from ${color} r g b / calc(alpha * ${opacity}))`);
  }

  /** 입력창의 글자. 값이 있으면 값, 없으면 안내 글자다. */
  function fieldText(el: Field, secret: boolean): RawText {
    const own = getComputedStyle(el);
    const color = own.webkitTextFillColor;
    // 값이 있는지만 본다. 비밀번호를 다루는 입력창의 값은 여기서 밖으로 나가지 않는다.
    const filled = el.value !== "";
    if (secret && filled) {
      return { ...textStyle(el, color), source: "secret" };
    }
    const hint = "placeholder" in el ? el.placeholder : "";
    const shown =
      el instanceof HTMLSelectElement
        ? (el.selectedOptions[0]?.text ?? "")
        : el.value;
    const style = textStyle(el, color);
    return {
      ...style,
      color: filled ? style.color : placeholderColor(el),
      source: "field",
      content: normalized(filled ? shown : hint),
      isValue: filled,
      contentBox: contentBox(el),
    };
  }

  function probe(elements: Element[]): number[] {
    return elements.map((el) => probes.push(el) - 1);
  }

  function readText({ element, type, secret }: ReadTarget) {
    if (type === "Container") return { text: null, probes: [] };
    if (isField(element)) {
      const hidden = secret || isPassword(element);
      // 입력창이 아닌 설계 요소가 가리키는 입력창의 값은 읽지 않는다.
      if (type !== "Input" && !isButtonInput(element)) {
        return { text: null, probes: [] };
      }
      const text = fieldText(element, hidden);
      return { text, probes: hidden ? [] : probe([element]) };
    }
    const { text, owners } = domText(element);
    return { text, probes: probe(owners) };
  }

  const readings = targets.map(readText);
  window.__samwiseProbe = probes;
  return readings;
}
