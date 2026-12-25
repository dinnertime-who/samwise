import { useEffect, useRef } from "react";
import {
  PanelHeader,
  Tree,
  type TreeNode,
  type TreeNote,
} from "../../../shared/ui";
import type { ElementPath } from "../../../shared/ui-spec";
import { elementIcon, elementLabel } from "../lib/labels.ts";
import { handleSpecKey } from "../lib/spec-keys.ts";
import { toggled } from "../model/selection.ts";
import { enteredPaths, targetAt, visibleChildren } from "../model/target.ts";
import { AddElementMenu } from "./add-element-menu.tsx";
import { commandsFor } from "./commands.ts";
import type { SpecEditor } from "./use-spec-editor.ts";
import { useTreeDrag } from "./use-tree-drag.ts";

function warningOf(editor: SpecEditor, path: ElementPath): string | undefined {
  const { unresolved, stale } = editor.expansion;
  if (unresolved.some((item) => item.path === path)) return "그리지 못한 자리";
  const left = stale.find((item) =>
    item.type === "override"
      ? item.placement === path
      : item.path.startsWith(`${path}/`),
  );
  if (!left) return undefined;
  return left.type === "override"
    ? "없어진 안쪽 요소에 남은 값이 있음"
    : "없어진 안쪽 요소에 남은 설정이 있음";
}

function buildNode(
  editor: SpecEditor,
  entered: ReadonlySet<ElementPath>,
  path: ElementPath,
  notesOf: NotesOf,
): TreeNode {
  const target = targetAt(editor, path);
  return {
    id: path,
    label: elementLabel(editor, path, target),
    icon: elementIcon(editor, path, target),
    warning: warningOf(editor, path),
    notes: notesOf(path),
    children: visibleChildren(editor.expansion, entered, path).map((child) =>
      buildNode(editor, entered, child, notesOf),
    ),
  };
}

/** 그 줄에 붙일 말 */
type NotesOf = (path: ElementPath) => TreeNote[];

const none: NotesOf = () => [];

/** 문서가 가진 요소의 트리와 '요소 추가' */
export function ElementTree({
  editor,
  notesOf = none,
}: {
  editor: SpecEditor;
  notesOf?: NotesOf;
}) {
  const { document, expansion, selected } = editor;
  const list = useRef<HTMLDivElement>(null);
  /** 키로 바꾼 뒤에는 선택한 줄로 초점을 옮긴다. 옮기거나 지운 줄은 초점을 잃는다. */
  const follow = useRef(false);
  const drag = useTreeDrag(editor, list);
  const commands = commandsFor(editor);
  const entered = enteredPaths(expansion, selected);
  const root = buildNode(editor, entered, document.spec.root, notesOf);

  useEffect(() => {
    if (!(follow.current && selected)) return;
    follow.current = false;
    list.current
      ?.querySelector<HTMLElement>(
        `[data-roving-key="${CSS.escape(selected)}"]`,
      )
      ?.focus();
  });

  return (
    <>
      <PanelHeader title={`${editor.document.name}의 요소`} />
      <div ref={list} className="relative">
        <Tree
          label={`${editor.document.name}의 요소`}
          groups={[{ id: "elements", items: [root] }]}
          selectedId={selected ?? undefined}
          selectedIds={editor.selection}
          onOpen={(path, extend) =>
            extend
              ? editor.selectMany(toggled(editor.selection, path))
              : editor.select(path)
          }
          onItemKeyDown={(event, path) => {
            const at = editor.at(path);
            const handled = handleSpecKey(event, {
              enter: () => {
                if (path !== selected) editor.select(path);
                else at.enter();
              },
              up: editor.up,
              remove: editor.selection.includes(path)
                ? commands.remove
                : at.remove,
              move: at.move,
            });
            follow.current = handled;
            return handled;
          }}
          itemAttributes={(path) => ({
            onPointerDown: (event) => drag.start(event, path),
            onDoubleClick: () => editor.at(path).enter(),
          })}
        />
        {drag.indicator}
      </div>
      {editor.canAdd && <AddElementMenu editor={editor} />}
    </>
  );
}
