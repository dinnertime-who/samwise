import type { ElementPath } from "../../../../../shared/ui-spec";
import type { Tool } from "../../../model/tool.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import type { Frame, Space } from "../space.ts";
import type { Camera } from "../use-camera.ts";

/** 끄는 동안에만 그리는 표시 */
export type Preview = {
  /** 놓일 자리를 보여주는 테두리 */
  ghosts?: Frame[];
  /** 놓이거나 그려질 프레임 */
  target?: Frame | null;
  /** 쌓는 곳에서 들어갈 자리의 선 */
  line?: Frame | null;
  /** 맞춘 자리를 알리는 선 */
  guides?: Frame[];
  /** 고르기 상자 */
  marquee?: Frame;
};

export type GestureContext = {
  /** 이벤트를 다루는 때의 최신 editor */
  editor(): SpecEditor;
  space(): Space | null;
  camera: Camera;
  tool: Tool;
  setTool(tool: Tool): void;
  show(preview: Preview | null): void;
  /** 그 자리에서 글자를 고친다. `fresh`는 방금 그려 아직 비어 있는 요소다. */
  editText(path: ElementPath, fresh: boolean): void;
};

export type Down = {
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
};

export const clientOf = (event: { clientX: number; clientY: number }) => ({
  x: event.clientX,
  y: event.clientY,
});
