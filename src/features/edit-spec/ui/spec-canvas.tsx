import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  SpecFrame,
  type SpecFrameHandle,
} from "../../../shared/ui-spec/render";
import { unresolvedText } from "../lib/labels.ts";
import { handleSpecKey } from "../lib/spec-keys.ts";
import { BlockedDialog } from "./blocked-dialog.tsx";
import { Overlay } from "./canvas/overlay.tsx";
import { useCanvasPointer } from "./canvas/use-canvas-pointer.ts";
import { useLayout } from "./canvas/use-layout.ts";
import { useResize } from "./canvas/use-resize.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

/** 작업 영역의 폭을 채울 때 좌우에 남기는 여백 */
const MARGIN = 48;

/** 작업 영역 안에서 눌렀지만 이 캔버스의 것인 키 */
function useKeys(editor: SpecEditor, area: HTMLElement | null) {
  const latest = useRef(editor);
  latest.current = editor;
  useEffect(() => {
    const main = area?.closest("main");
    if (!main) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.target as Element).closest("dialog, input, select")) return;
      const current = latest.current;
      const handled = handleSpecKey(event, {
        enter: () => current.enter(),
        up: current.up,
        remove: current.remove,
        move: current.move,
      });
      if (handled) event.preventDefault();
    };
    main.addEventListener("keydown", onKeyDown);
    return () => main.removeEventListener("keydown", onKeyDown);
  }, [area]);
}

function useWidth(area: HTMLElement | null): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const main = area?.closest("main");
    if (!main) return;
    const observer = new ResizeObserver(() => setWidth(main.clientWidth));
    observer.observe(main);
    return () => observer.disconnect();
  }, [area]);
  return width;
}

/** 배율을 주기 전의 크기 */
function useNaturalSize(element: HTMLElement | null) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      setSize((last) =>
        last.width === width && last.height === height
          ? last
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return size;
}

/**
 * 그리는 틀의 호스트에는 스타일을 줄 수 없어 감싼 요소에 배율을 준다. 배율은 자리를 바꾸지
 * 않으므로 바깥 상자에 줄인 크기를 준다.
 */
function scaled(
  scale: number,
  size: { width: number; height: number },
): { box?: CSSProperties; content?: CSSProperties } {
  if (scale === 1) return {};
  return {
    box: { width: size.width * scale, height: size.height * scale },
    content: { transform: `scale(${scale})`, transformOrigin: "top left" },
  };
}

/** 고치는 문서의 실제 모습과 그 위의 선택 표시 */
export function SpecCanvas({
  editor,
  width,
  minHeight,
  scale = 1,
  paper = false,
}: {
  editor: SpecEditor;
  /** "area"면 작업 영역에서 좌우 여백을 뺀 폭, "content"면 내용만큼 */
  width: number | "content" | "area";
  minHeight: number;
  /** 화면에 보이는 비율. 선택 표시와 손잡이는 비율과 상관없이 같은 크기다. */
  scale?: number;
  /** 그린 것이 화면 하나라 흰 바탕을 둔다. */
  paper?: boolean;
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<SpecFrameHandle | null>(null);
  const areaWidth = useWidth(area);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const style = scaled(scale, useNaturalSize(content));
  const layout = useLayout(editor, handle, stage);
  const pointer = useCanvasPointer(editor, handle, stage);
  const resize = useResize(editor, area, scale);
  useKeys(editor, area);
  editor.sizes.current = (path) => {
    const rect = handle?.find(path)?.getBoundingClientRect();
    return rect
      ? { width: rect.width / scale, height: rect.height / scale }
      : null;
  };

  const selected = editor.selected
    ? editor.expansion.spec.elements[editor.selected]
    : undefined;
  // 안쪽 요소의 너비는 원본에서 정한다.
  const resizable =
    selected?.props.width.mode === "fixed" && editor.target?.type !== "inner";

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 키는 작업 영역이 받는다
    <div
      ref={setArea}
      tabIndex={-1}
      className="flex min-h-full w-fit min-w-full select-none p-12 outline-none"
      onPointerDown={pointer.onPointerDown}
      onDoubleClick={pointer.onDoubleClick}
    >
      <div ref={setStage} className="relative m-auto" style={style.box}>
        <div
          ref={setContent}
          data-scaled
          className={`w-max ${paper ? "bg-panel" : ""}`}
          style={style.content}
        >
          <SpecFrame
            ref={setHandle}
            expansion={editor.expansion}
            width={
              width === "area" ? Math.max(0, areaWidth - MARGIN * 2) : width
            }
            minHeight={minHeight}
            interactive={false}
            showEmpty
            unresolvedLabel={unresolvedText}
          />
        </div>
        <div className="pointer-events-none absolute inset-0">
          {layout && (
            <Overlay
              layout={layout}
              scale={scale}
              onGrab={
                resizable
                  ? (side, event) => resize(layout, side, event)
                  : undefined
              }
            />
          )}
          {pointer.dropLine && (
            <div
              data-drop
              className="absolute bg-design"
              style={pointer.dropLine}
            />
          )}
        </div>
      </div>
      <BlockedDialog editor={editor} />
    </div>
  );
}
