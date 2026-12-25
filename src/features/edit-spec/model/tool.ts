import type { Drawable } from "./draw.ts";

/** 캔버스를 눌렀을 때 하는 일 */
export type Tool =
  { kind: "select" } | { kind: "hand" } | { kind: "draw"; drawable: Drawable };

export const SELECT: Tool = { kind: "select" };

export const drawing = (drawable: Drawable): Tool => ({
  kind: "draw",
  drawable,
});
