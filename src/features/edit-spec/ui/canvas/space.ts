import type { ElementPath } from "../../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import { type Box, centerOf, type Point, rotate } from "../../model/box.ts";
import { chainOf } from "../../model/selection.ts";
import type { SpecEditor } from "../use-spec-editor.ts";

/** 작업 영역의 px로 잰 상자. 가운데를 두고 돌아가 있다. */
export type Frame = {
  center: Point;
  width: number;
  height: number;
  /** 시계 방향의 각도 */
  angle: number;
};

/** 문서의 자리, 작업 영역의 자리, 포인터의 자리를 서로 바꾼다. */
export type Space = {
  zoom: number;
  handle: SpecFrameHandle;
  /** 부모 안에서의 자리와 크기 */
  boxOf(path: ElementPath): Box | null;
  /** 바깥까지 모두 더한 각도 */
  angleOf(path: ElementPath): number;
  frameOf(path: ElementPath): Frame | null;
  /** `path` 안쪽의 상자가 작업 영역에서 있는 자리 */
  frameIn(path: ElementPath, box: Box): Frame | null;
  /** 포인터가 `path` 안쪽에서 있는 자리 */
  pointIn(path: ElementPath, client: Point): Point | null;
  /** 포인터의 자리를 작업 영역의 자리로 */
  inArea(client: Point): Point;
  /** 요소의 가운데. 포인터와 같은 좌표다. */
  clientCenter(path: ElementPath): Point | null;
};

const half = ({ width, height }: { width: number; height: number }) => ({
  x: width / 2,
  y: height / 2,
});

export function createSpace(
  editor: SpecEditor,
  handle: SpecFrameHandle,
  { area, zoom }: { area: Element; zoom: number },
): Space {
  const { expansion } = editor;
  const origin = area.getBoundingClientRect();

  const angleOf = (path: ElementPath) =>
    chainOf(expansion, path).reduce(
      (sum, step) => sum + (expansion.spec.elements[step]?.props.rotation ?? 0),
      0,
    );

  /** 돌리기 전의 크기. 돌리지 않았으면 소수점까지 읽는다. */
  const sizeOf = (element: HTMLElement, angle: number) => {
    if (angle !== 0) {
      return { width: element.offsetWidth, height: element.offsetHeight };
    }
    const { width, height } = element.getBoundingClientRect();
    return { width: width / zoom, height: height / zoom };
  };

  const clientCenter = (path: ElementPath) => {
    const rect = handle.find(path)?.getBoundingClientRect();
    return rect
      ? centerOf({
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        })
      : null;
  };

  const read = (path: ElementPath) => {
    const element = handle.find(path);
    const center = clientCenter(path);
    if (!(element && center)) return null;
    const angle = angleOf(path);
    return { element, center, angle, size: sizeOf(element, angle) };
  };

  return {
    zoom,
    handle,
    inArea: ({ x, y }) => ({ x: x - origin.left, y: y - origin.top }),
    angleOf,
    clientCenter,
    boxOf(path) {
      const found = read(path);
      if (!found) return null;
      const { element, size } = found;
      const root = path === expansion.spec.root;
      return {
        x: root ? 0 : element.offsetLeft,
        y: root ? 0 : element.offsetTop,
        ...size,
      };
    },
    frameOf(path) {
      const found = read(path);
      if (!found) return null;
      const { center, size, angle } = found;
      return {
        center: { x: center.x - origin.left, y: center.y - origin.top },
        width: size.width * zoom,
        height: size.height * zoom,
        angle,
      };
    },
    frameIn(path, box) {
      const found = read(path);
      if (!found) return null;
      const { element, center, size, angle } = found;
      const at = centerOf(box);
      const middle = half(size);
      const away = rotate(
        {
          x: (at.x + element.clientLeft - middle.x) * zoom,
          y: (at.y + element.clientTop - middle.y) * zoom,
        },
        angle,
      );
      return {
        center: {
          x: center.x + away.x - origin.left,
          y: center.y + away.y - origin.top,
        },
        width: box.width * zoom,
        height: box.height * zoom,
        angle,
      };
    },
    pointIn(path, client) {
      const found = read(path);
      if (!found) return null;
      const { element, center, size, angle } = found;
      const away = rotate(
        {
          x: (client.x - center.x) / zoom,
          y: (client.y - center.y) / zoom,
        },
        -angle,
      );
      const middle = half(size);
      return {
        x: away.x + middle.x - element.clientLeft,
        y: away.y + middle.y - element.clientTop,
      };
    },
  };
}
