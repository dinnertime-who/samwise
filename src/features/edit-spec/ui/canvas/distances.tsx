import type { ElementPath } from "../../../../shared/ui-spec";
import {
  type MeasureLine,
  measureLines,
  type Rect,
} from "../../model/measure.ts";
import { childPaths, parentPath } from "../../model/target.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Frame, Space } from "./space.ts";

const TICK = 9;

const shown = (value: number) => Math.round(value * 10) / 10;

const rectOf = ({ center, width, height }: Frame): Rect => ({
  left: center.x - width / 2,
  top: center.y - height / 2,
  width,
  height,
});

/** 선의 자리는 화면의 px, 숫자는 설계의 px다. */
function Line({ axis, x, y, length, value }: MeasureLine & { value: number }) {
  const vertical = axis === "y";
  const along = vertical
    ? { left: x, top: y, width: 1, height: length }
    : { left: x, top: y, width: length, height: 1 };
  const tick = (offset: number) =>
    vertical
      ? { left: x - (TICK - 1) / 2, top: y + offset, width: TICK, height: 1 }
      : { left: x + offset, top: y - (TICK - 1) / 2, width: 1, height: TICK };
  const label = vertical
    ? { left: x + 8, top: y + length / 2, transform: "translateY(-50%)" }
    : { left: x + length / 2, top: y + 8, transform: "translateX(-50%)" };
  return (
    <>
      <div className="absolute bg-design" style={along} />
      <div className="absolute bg-design" style={tick(0)} />
      <div className="absolute bg-design" style={tick(length - 1)} />
      <span
        className="absolute rounded-sm bg-background px-0.5 font-semibold text-2xs text-design"
        style={label}
      >
        {shown(value)}
      </span>
    </>
  );
}

/** ⌥를 누르고 있는 동안 보이는, 고른 요소에서 부모와 이웃까지의 거리 */
export function Distances({
  editor,
  space,
  path,
}: {
  editor: SpecEditor;
  space: Space;
  path: ElementPath;
}) {
  const { expansion } = editor;
  const parent = parentPath(expansion, path);
  if (parent === null) return null;
  const rect = (at: ElementPath | undefined) => {
    const frame = at === undefined ? null : space.frameOf(at);
    return frame ? rectOf(frame) : undefined;
  };
  const own = rect(path);
  const outer = rect(parent);
  if (!(own && outer)) return null;
  const container = expansion.spec.elements[parent];
  const direction =
    container?.type === "Container" ? container.props.direction : "none";
  const siblings = childPaths(expansion, parent);
  const index = siblings.indexOf(path);
  const stacked = direction !== "none";
  return measureLines(own, {
    parent: outer,
    previous: stacked ? rect(siblings[index - 1]) : undefined,
    next: stacked ? rect(siblings[index + 1]) : undefined,
    direction: stacked ? direction : "vertical",
  }).map((line) => (
    <Line
      key={`${line.axis}:${line.x}:${line.y}`}
      {...line}
      value={line.length / space.zoom}
    />
  ));
}
