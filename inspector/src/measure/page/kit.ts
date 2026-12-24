import type { RawBox } from "../raw.ts";

export function installKit(): void {
  const context = document.createElement("canvas").getContext("2d");

  function srgb(color: string): string {
    if (!context) return color;
    context.fillStyle = "#000";
    context.fillStyle = `rgb(from ${color} r g b)`;
    return String(context.fillStyle);
  }

  function parentOf(el: Element): Element | null {
    const root = el.getRootNode();
    const host = root instanceof ShadowRoot ? root.host : null;
    return el.assignedSlot ?? el.parentElement ?? host;
  }

  function toDocument({ x, y, width, height }: DOMRect): RawBox {
    return { x: x + scrollX, y: y + scrollY, width, height };
  }

  window.__samwiseKit = { srgb, parentOf, toDocument };
}
