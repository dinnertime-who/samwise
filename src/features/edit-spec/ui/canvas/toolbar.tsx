import type { ReactNode } from "react";
import {
  Icon,
  type IconName,
  MenuButton,
  Tooltip,
} from "../../../../shared/ui";
import { TYPE_ICON, TYPE_LABEL } from "../../lib/labels.ts";
import type { Drawable } from "../../model/draw.ts";
import { drawing, SELECT, type Tool } from "../../model/tool.ts";
import { IconPicker } from "../icon-picker.tsx";
import type { SpecEditor } from "../use-spec-editor.ts";
import type { Camera } from "./use-camera.ts";

type Item = { tool: Tool; label: string; icon: IconName; keys: string };

const HAND: Tool = { kind: "hand" };

const drawItem = (
  type: Exclude<Drawable["type"], "Icon" | "Component">,
  keys: string,
): Item => ({
  tool: drawing({ type }),
  label: TYPE_LABEL[type],
  icon: TYPE_ICON[type],
  keys,
});

const POINTERS: Item[] = [
  { tool: SELECT, label: "선택", icon: "pointer", keys: "V" },
  { tool: HAND, label: "화면 움직이기", icon: "hand", keys: "H" },
];

const SHAPES: Item[] = [
  drawItem("Container", "F"),
  drawItem("Rectangle", "R"),
  drawItem("Ellipse", "O"),
  drawItem("Line", "L"),
  drawItem("Text", "T"),
];

const PARTS: Item[] = [drawItem("Button", "B"), drawItem("Input", "I")];

const idOf = (tool: Tool) =>
  tool.kind === "draw" ? `draw:${tool.drawable.type}` : tool.kind;

const LOOK =
  "flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted aria-pressed:bg-pick aria-pressed:text-pick-ink";

function ToolButton({
  item,
  current,
  onPick,
}: {
  item: Item;
  current: Tool;
  onPick: (tool: Tool) => void;
}) {
  return (
    <Tooltip text={`${item.label} (${item.keys})`}>
      <button
        type="button"
        aria-label={item.label}
        aria-pressed={idOf(item.tool) === idOf(current)}
        aria-keyshortcuts={item.keys}
        className={LOOK}
        onClick={() => onPick(item.tool)}
      >
        <Icon name={item.icon} />
      </button>
    </Tooltip>
  );
}

const Divider = () => (
  <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
);

function ComponentMenu({
  editor,
  onPick,
}: {
  editor: SpecEditor;
  onPick: (tool: Tool) => void;
}) {
  const items = editor.addable().map(({ component, blocked }) => ({
    id: component.document.id,
    label: component.document.name,
    hint: component.owner === null ? "워크스페이스" : "프로젝트",
    disabledReason: blocked && "이 컴포넌트가 자기 자신을 담게 됩니다",
    onSelect: () =>
      onPick(
        drawing({ type: "Component", componentId: component.document.id }),
      ),
  }));
  if (items.length === 0) return null;
  return (
    <MenuButton
      label="컴포넌트 놓기"
      trigger="icon"
      sections={[{ id: "components", title: "컴포넌트", items }]}
    >
      <Icon name="component" />
    </MenuButton>
  );
}

function ZoomControls({
  camera,
  onFit,
}: {
  camera: Camera;
  onFit: () => void;
}) {
  const percent = Math.round(camera.view.zoom * 100);
  const button = (label: string, run: () => void, content: ReactNode) => (
    <Tooltip text={label}>
      <button type="button" aria-label={label} className={LOOK} onClick={run}>
        {content}
      </button>
    </Tooltip>
  );
  return (
    <>
      {button("작게", camera.zoomOut, <Icon name="minus" />)}
      <Tooltip text="실제 크기로 (⌘0)">
        <button
          type="button"
          data-scale
          aria-label={`비율 ${percent}%, 실제 크기로`}
          className="h-8 w-13 rounded-lg text-muted-foreground tabular-nums hover:bg-muted"
          onClick={() => camera.zoomTo(1)}
        >
          {percent}%
        </button>
      </Tooltip>
      {button("크게", camera.zoomIn, <Icon name="plus" />)}
      {button("모두 보기 (⇧1)", onFit, <Icon name="fit" />)}
    </>
  );
}

/** 작업 영역 아래 가운데의 도구 막대 */
export function Toolbar({
  editor,
  tool,
  onTool,
  camera,
  onFit,
}: {
  editor: SpecEditor;
  tool: Tool;
  onTool: (tool: Tool) => void;
  camera: Camera;
  onFit: () => void;
}) {
  const buttons = (items: Item[]) =>
    items.map((item) => (
      <ToolButton key={item.label} item={item} current={tool} onPick={onTool} />
    ));
  return (
    // 막대를 누르는 것은 캔버스를 누르는 일이 아니다.
    <div
      role="toolbar"
      aria-label="그리기 도구"
      className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-border bg-background p-1 shadow-md"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {buttons(POINTERS)}
      <Divider />
      {buttons(SHAPES)}
      <IconPicker
        label="아이콘"
        onPick={(icon) => onTool(drawing({ type: "Icon", ...icon }))}
      >
        <button
          type="button"
          aria-label="아이콘"
          aria-pressed={idOf(tool) === "draw:Icon"}
          className={LOOK}
        >
          <Icon name="icon" />
        </button>
      </IconPicker>
      <Divider />
      {buttons(PARTS)}
      <ComponentMenu editor={editor} onPick={onTool} />
      <Divider />
      <ZoomControls camera={camera} onFit={onFit} />
    </div>
  );
}
