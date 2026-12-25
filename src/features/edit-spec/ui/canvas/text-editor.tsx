import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { takenByComposition } from "../../../../shared/lib/composing.ts";
import {
  type BaseElement,
  type ElementPath,
  isTextual,
} from "../../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Frame, Space } from "./space.ts";
import { useMarks } from "./use-marks.ts";

/** 캔버스에서 고치는 글자. 입력창은 안내 글자다. */
export function editableText(
  element: BaseElement | undefined,
): { field: "text" | "placeholder"; value: string } | null {
  if (!element || !isTextual(element)) return null;
  return element.type === "Input"
    ? { field: "placeholder", value: element.props.placeholder }
    : { field: "text", value: element.props.text };
}

const COPIED = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "textAlign",
  "paddingLeft",
  "paddingRight",
  "paddingBottom",
  "borderLeftWidth",
  "borderRightWidth",
  "borderTopWidth",
  "borderBottomWidth",
] as const;

/** 버튼과 입력창은 글자를 세로 가운데에 두므로 위 여백으로 맞춘다. */
function topPadding(
  element: BaseElement,
  {
    style,
    height,
    lines,
  }: { style: CSSStyleDeclaration; height: number; lines: number },
): number {
  const padding = Number.parseFloat(style.paddingTop);
  if (element.type === "Text") return padding;
  const text = Number.parseFloat(style.lineHeight) * lines;
  return (
    Math.max(0, (height - text) / 2) - Number.parseFloat(style.borderTopWidth)
  );
}

function readStyle(
  node: HTMLElement,
  element: BaseElement,
  lines: number,
): CSSProperties {
  const style = getComputedStyle(node);
  const copied = Object.fromEntries(COPIED.map((name) => [name, style[name]]));
  const color = isTextual(element) ? element.props.color : undefined;
  const hug = element.props.width.mode === "hug";
  return {
    ...copied,
    paddingTop: topPadding(element, {
      style,
      height: node.offsetHeight,
      lines,
    }),
    color,
    caretColor: color,
    whiteSpace: hug ? "pre" : "pre-wrap",
  };
}

function placedStyle(frame: Frame, zoom: number): CSSProperties {
  const width = frame.width / zoom;
  const height = frame.height / zoom;
  return {
    // 커서가 들어갈 자리를 남긴다. 딱 맞으면 마지막 글자에서 줄이 밀린다.
    width: width + 2,
    height,
    left: frame.center.x - width / 2,
    top: frame.center.y - height / 2,
    transform: `rotate(${frame.angle}deg) scale(${zoom})`,
  };
}

/**
 * 그린 글자 바로 위에서 고치는 칸. 치는 대로 문서에 적고, 그동안 원래 글자는 감춘다.
 * Esc나 바깥을 누르면 끝낸다. 텍스트는 Enter가 줄을 바꾸고 나머지는 끝낸다.
 */
export function TextEditor({
  editor,
  handle,
  space,
  path,
  onDone,
}: {
  editor: SpecEditor;
  handle: SpecFrameHandle;
  space: () => Space | null;
  path: ElementPath;
  onDone: (text: string) => void;
}) {
  const element = editor.expansion.spec.elements[path];
  const editable = editableText(element);
  const area = useRef<HTMLTextAreaElement>(null);
  // 한글 조합이 끊기지 않게 칸의 글자는 따로 둔다.
  const [draft, setDraft] = useState(editable?.value ?? "");
  const [look, setLook] = useState<CSSProperties | null>(null);
  const marks = useMarks({ selection: [path], hover: null }, handle, space);
  const frame = marks.selected[0]?.frame;
  const zoom = space()?.zoom ?? 1;
  const lines = draft.split("\n").length;

  useLayoutEffect(() => {
    const node = handle.find(path);
    if (!node || !element) return;
    setLook(readStyle(node, element, lines));
    node.style.setProperty("-webkit-text-fill-color", "transparent");
    return () => {
      node.style.removeProperty("-webkit-text-fill-color");
    };
  }, [handle, path, element, lines]);

  const ready = frame !== undefined && look !== null;
  useEffect(() => {
    if (!ready) return;
    area.current?.focus({ preventScroll: true });
    area.current?.select();
  }, [ready]);

  if (!(editable && ready)) return null;
  const { field } = editable;

  const type = (text: string) => {
    setDraft(text);
    const at = editor.at(path);
    const key = `text:${path}`;
    if (at.target?.type === "own") at.setProps({ [field]: text }, key);
    else at.setOverride(field, text, key);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (takenByComposition(event)) return;
    const breaks = element.type === "Text" && !(event.metaKey || event.ctrlKey);
    const ends = event.key === "Escape" || (event.key === "Enter" && !breaks);
    if (!ends) return;
    event.preventDefault();
    event.stopPropagation();
    area.current?.blur();
  };

  return (
    <textarea
      ref={area}
      aria-label="글자 고치기"
      data-text-editor
      value={draft}
      spellCheck={false}
      rows={1}
      className="pointer-events-auto absolute resize-none overflow-hidden border-solid border-transparent bg-transparent outline-none"
      style={{ ...look, ...placedStyle(frame, zoom) }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onChange={(event) => type(event.currentTarget.value)}
      onKeyDown={onKeyDown}
      onBlur={() => onDone(draft)}
    />
  );
}
