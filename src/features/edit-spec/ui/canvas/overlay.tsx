import type { PointerEvent, ReactNode } from "react";
import { boundsOf } from "../../model/box.ts";
import type { Grip } from "../../model/resize.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { FrameBox } from "./frame-box.tsx";
import type { GestureContext, Preview } from "./gestures/context.ts";
import { startLineEnd, startResize } from "./gestures/resize.ts";
import { startRotate } from "./gestures/rotate.ts";
import { LineHandles, ResizeHandles } from "./handles.tsx";
import type { Frame } from "./space.ts";
import type { Marks } from "./use-marks.ts";

const BADGE_GAP = 8;

const shown = (value: number) => Math.round(value * 10) / 10;

/** 고른 요소 아래의 '가로 × 세로' */
function SizeBadge({ frames, zoom }: { frames: Frame[]; zoom: number }) {
  const bounds = boundsOf(
    frames.map(({ center, width, height }) => ({
      x: center.x - width / 2,
      y: center.y - height / 2,
      width,
      height,
    })),
  );
  return (
    <span
      data-size
      className="absolute -translate-x-1/2 whitespace-nowrap rounded-sm bg-design px-1.5 py-0.5 text-2xs text-primary-foreground"
      style={{
        left: bounds.x + bounds.width / 2,
        top: bounds.y + bounds.height + BADGE_GAP,
      }}
    >
      {shown(bounds.width / zoom)} × {shown(bounds.height / zoom)}
    </span>
  );
}

/** 하나만 골랐고 크기를 바꿀 수 있는 요소의 손잡이 */
function Handles({
  editor,
  context,
  frame,
}: {
  editor: SpecEditor;
  context: GestureContext;
  frame: Frame;
}): ReactNode {
  const { target, document, host } = editor;
  if (!target || target.type === "inner") return null;
  const { key } = target;
  const isRoot = key === document.spec.root;
  // 페이지의 맨 바깥은 화면이라 크기를 화면 크기가 정한다.
  if (isRoot && !host.componentId) return null;
  const grab = (event: PointerEvent, start: () => void) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    start();
  };
  const element = document.spec.elements[key];
  if (element?.type === "Line" && !isRoot) {
    return (
      <LineHandles
        frame={frame}
        flip={element.props.flip}
        onGrab={(end, event) =>
          grab(event, () => startLineEnd(context, { key, end }, event))
        }
      />
    );
  }
  const resize = (grip: Grip, event: PointerEvent) =>
    grab(event, () => startResize(context, { key, grip }, event));
  const rotates = target.type === "own" && !isRoot;
  return (
    <ResizeHandles
      frame={frame}
      onResize={resize}
      onRotate={
        rotates
          ? (event) => grab(event, () => startRotate(context, key, event))
          : undefined
      }
    />
  );
}

/** 끄는 동안의 표시 */
function PreviewMarks({ preview }: { preview: Preview }) {
  const { ghosts = [], guides = [], target, line, marquee } = preview;
  return (
    <>
      {target && (
        <FrameBox
          data-drop-target
          frame={target}
          outset={1}
          className="border-2 border-design"
        />
      )}
      {ghosts.map((frame) => (
        <FrameBox
          key={`${frame.center.x}:${frame.center.y}`}
          data-ghost
          frame={frame}
          className="border border-design bg-design/10"
        />
      ))}
      {line && <FrameBox data-drop frame={line} className="bg-design" />}
      {guides.map((frame) => (
        <FrameBox
          key={`${frame.center.x}:${frame.center.y}:${frame.width}`}
          data-guide
          frame={frame}
          className="bg-design"
        />
      ))}
      {marquee && (
        <FrameBox
          data-marquee
          frame={marquee}
          className="border border-design bg-design/10"
        />
      )}
    </>
  );
}

/** 고른 요소, 마우스를 올린 요소, 끄는 동안의 표시 */
export function Overlay({
  editor,
  context,
  marks,
  preview,
  zoom,
  grabbable,
}: {
  editor: SpecEditor;
  context: GestureContext;
  marks: Marks;
  preview: Preview | null;
  /** 손잡이를 둘지. 그리거나 화면을 움직이는 도구를 들었으면 누르기를 가로채지 않는다. */
  grabbable: boolean;
  zoom: number;
}) {
  const { selected, hover } = marks;
  const [only] = selected;
  return (
    <>
      {hover && !preview && (
        <FrameBox
          data-hover
          frame={hover}
          className="border-2 border-design/60"
        />
      )}
      {selected.map(({ path, frame }) => (
        <FrameBox
          key={path}
          data-selection
          frame={frame}
          outset={1}
          className="border border-design"
        />
      ))}
      {selected.length > 0 && !preview?.ghosts && (
        <SizeBadge frames={selected.map(({ frame }) => frame)} zoom={zoom} />
      )}
      {grabbable && selected.length === 1 && only.path === editor.selected && (
        <Handles editor={editor} context={context} frame={only.frame} />
      )}
      {preview && <PreviewMarks preview={preview} />}
    </>
  );
}
