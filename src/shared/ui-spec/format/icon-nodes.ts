import { z } from "zod";

/*
 * 아이콘의 그림. 24×24 자리에 그리는 SVG 조각을 문서에 그대로 담아, 아이콘 묶음이 없는 곳에서도
 * 같게 그린다. 태그와 속성을 정해 두어 주소나 스크립트를 끼워 넣지 못한다.
 */
const TAGS = [
  "path",
  "circle",
  "rect",
  "line",
  "polyline",
  "polygon",
  "ellipse",
] as const;

const ATTRIBUTES = [
  "d",
  "points",
  "x",
  "y",
  "width",
  "height",
  "rx",
  "ry",
  "cx",
  "cy",
  "r",
  "x1",
  "y1",
  "x2",
  "y2",
  "fill",
] as const;

const valueSchema = z
  .string()
  .max(10_000)
  .regex(/^[a-zA-Z0-9 ,.+-]*$/);

export const iconNodesSchema = z.array(
  z.tuple([z.enum(TAGS), z.partialRecord(z.enum(ATTRIBUTES), valueSchema)]),
);

export type IconNodes = z.infer<typeof iconNodesSchema>;

/** 아이콘 묶음의 조각에서 그리는 데 쓰는 속성만 남긴다. 그릴 수 없는 조각이면 null이다. */
export function toIconNodes(
  source: readonly (readonly [string, Record<string, unknown>])[],
): IconNodes | null {
  const known = new Set<string>(ATTRIBUTES);
  const nodes = source.map(([tag, attributes]) => [
    tag,
    Object.fromEntries(
      Object.entries(attributes)
        .filter(([name, value]) => known.has(name) && value !== undefined)
        .map(([name, value]) => [name, String(value)]),
    ),
  ]);
  const parsed = iconNodesSchema.safeParse(nodes);
  return parsed.success ? parsed.data : null;
}
