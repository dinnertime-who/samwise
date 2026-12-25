import { showAlert } from "../../../entities/workspace";
import { type ElementKey, findParent } from "../../../shared/ui-spec";
import {
  type Alignment,
  alignElements,
  isPositioned,
  nudge,
  type Order,
  orderElements,
} from "../model/arrange.ts";
import {
  type Clip,
  componentsIn,
  copyElements,
  pasteElements,
} from "../model/clipboard.ts";
import type { Drop } from "../model/drop.ts";
import {
  groupElements,
  stackElements,
  ungroupElement,
} from "../model/group.ts";
import { acceptsChildren, isFree } from "../model/operations.ts";
import { movableKeys } from "../model/selection.ts";
import { type Direction, type Measured, setDirection } from "../model/stack.ts";
import { childPaths, parentPath } from "../model/target.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

/** 앱 안에서만 쓰는 클립보드. 다른 컴포넌트와 페이지에도 붙인다. */
let clip: Clip | null = null;

/** 붙인 것이 원본과 겹쳐 안 보이지 않게 옮기는 거리 */
const PASTE_SHIFT = 10;

function measured(editor: SpecEditor): Measured {
  return {
    boxOf: editor.boxes.current,
    shownSize: (key) => editor.expansion.spec.elements[key]?.props ?? null,
  };
}

/** 붙일 자리. 고른 프레임의 안, 복사한 것을 그대로 고르고 있거나 프레임이 아니면 그 뒤다. */
function pastePlace(editor: SpecEditor, source: Clip): Drop | null {
  const { spec } = editor.document;
  const accepts = acceptsChildren(editor);
  const { target } = editor;
  const key = target && target.type !== "inner" ? target.key : undefined;
  const element = key === undefined ? undefined : spec.elements[key];
  const copied = key !== undefined && source.roots.includes(key);
  if (key !== undefined && element && accepts(element) && !copied) {
    return { parent: key, index: element.children.length };
  }
  const last = movableKeys(editor, editor.selection).pop();
  const beside = last === undefined ? null : findParent(spec, last);
  if (beside) return { parent: beside.parent, index: beside.index + 1 };
  const root = spec.elements[spec.root];
  return root && accepts(root)
    ? { parent: spec.root, index: root.children.length }
    : null;
}

/** 이 문서에 넣을 수 없는 컴포넌트가 들었으면 이유를 알린다. */
function canHold(editor: SpecEditor, source: Clip): boolean {
  const allowed = new Set(
    editor
      .addable()
      .filter(({ blocked }) => !blocked)
      .map(({ component }) => component.document.id),
  );
  const ok = componentsIn(source).every((id) => allowed.has(id));
  if (!ok) {
    showAlert(
      "붙일 수 없습니다. 여기서 쓸 수 없거나 자기 자신을 담게 되는 컴포넌트가 들어 있습니다.",
    );
  }
  return ok;
}

export type Commands = ReturnType<typeof commandsFor>;

/** 고른 요소에 하는 일. 단축키, 패널, 요소 목록이 함께 쓴다. */
export function commandsFor(editor: SpecEditor) {
  const { document, expansion, selection } = editor;
  const keys = movableKeys(editor, selection);
  const selectKeys = (next: readonly ElementKey[]) => ({ select: next });

  const paste = (source: Clip) => {
    const destination = pastePlace(editor, source);
    if (!destination) return;
    if (!canHold(editor, source) || !editor.checkAddition()) return;
    const siblings: ElementKey[] =
      document.spec.elements[destination.parent]?.children ?? [];
    const over = source.roots.some((root) => siblings.includes(root));
    const result = pasteElements(document, source, {
      destination,
      accepts: acceptsChildren(editor),
      shift: over && isFree(editor, destination.parent) ? PASTE_SHIFT : 0,
    });
    if (result) editor.commit(result.document, selectKeys(result.keys));
  };

  const copy = () => {
    if (keys.length > 0) clip = copyElements(document, keys);
  };

  /** 바로 앞이나 뒤의 형제와 자리를 바꾼다. 쌓는 방향의 화살표만 쓴다. */
  const swap = (step: 1 | -1, axis: "x" | "y") => {
    const parent = keys[0] && findParent(document.spec, keys[0])?.parent;
    const outer = parent ? expansion.spec.elements[parent] : undefined;
    if (outer?.type !== "Container") return;
    const along = outer.props.direction === "vertical" ? "y" : "x";
    if (along !== axis) return;
    const next = orderElements(
      document,
      keys,
      step > 0 ? "forward" : "backward",
    );
    editor.commit(next);
  };

  return {
    keys,
    copy,
    cut() {
      copy();
      editor.removeMany(keys);
    },
    paste() {
      if (clip) paste(clip);
    },
    duplicate() {
      if (keys.length > 0) paste(copyElements(document, keys));
    },
    remove: () => editor.removeMany(keys),
    /** 화살표. 자유롭게 놓인 요소는 옮기고, 쌓인 요소는 차례를 바꾼다. */
    arrow(axis: "x" | "y", step: 1 | -1, distance: number) {
      if (keys.length === 0) return;
      if (!keys.every((key) => isPositioned(document.spec, key))) {
        swap(step, axis);
        return;
      }
      const by = { x: 0, y: 0, [axis]: step * distance };
      editor.commit(nudge(document, keys, by), {
        coalesceKey: `nudge:${keys.join()}`,
      });
    },
    align(alignment: Alignment) {
      const { boxOf } = measured(editor);
      if (keys.length === 0) return;
      editor.commit(alignElements(document, keys, { alignment, boxOf }));
    },
    order(order: Order) {
      if (keys.length > 0) editor.commit(orderElements(document, keys, order));
    },
    group() {
      const result = groupElements(document, keys, measured(editor));
      if (result) editor.commit(result.document, selectKeys([result.key]));
    },
    ungroup() {
      let next = document;
      const opened: ElementKey[] = [];
      for (const key of keys) {
        const result = ungroupElement(next, key, measured(editor));
        if (!result) continue;
        next = result.document;
        opened.push(...result.keys);
      }
      if (opened.length > 0) editor.commit(next, selectKeys(opened));
    },
    /** 고른 프레임을 쌓는 프레임으로, 프레임이 아니면 감싸서 쌓는다. */
    stack(direction?: Exclude<Direction, "none">) {
      const { target } = editor;
      if (target?.type === "own" && target.element.type === "Container") {
        editor.commit(
          setDirection(document, target.key, {
            direction,
            measured: measured(editor),
          }),
        );
        return;
      }
      const result = stackElements(document, keys, measured(editor));
      if (result) editor.commit(result.document, selectKeys([result.key]));
    },
    unstack() {
      const { target } = editor;
      if (target?.type !== "own") return;
      editor.commit(
        setDirection(document, target.key, {
          direction: "none",
          measured: measured(editor),
        }),
      );
    },
    /** 고른 것과 같은 부모의 요소 전부. 고른 것이 없으면 맨 바깥의 바로 안쪽 */
    selectAll() {
      const [first] = selection;
      const parent = first === undefined ? null : parentPath(expansion, first);
      editor.selectMany(childPaths(expansion, parent ?? expansion.spec.root));
    },
    selectChildren() {
      const inside = selection.flatMap((path) => childPaths(expansion, path));
      if (inside.length > 0) editor.selectMany(inside);
    },
    selectParent() {
      const outer = selection.flatMap(
        (path) => parentPath(expansion, path) ?? [],
      );
      if (outer.length > 0) editor.selectMany([...new Set(outer)]);
    },
    clear: () => editor.select(null),
  };
}
