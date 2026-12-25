import { useCallback, useMemo, useRef, useState } from "react";
import {
  editDocument,
  endCoalescing,
  getWorkspaceState,
  rereadWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  type AddableComponent,
  type AnyDocument,
  checkElementAddition,
  checkElementDeletion,
  type DeletionCheck,
  type DocumentRef,
  type Editable,
  type ElementKey,
  type ElementPath,
  type ElementReference,
  type ExpandHost,
  type Expansion,
  expandSpec,
  listAddableComponents,
  type Override,
  type OverrideField,
  type Size,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import type { BoxOf } from "../model/box.ts";
import type { Drop } from "../model/drop.ts";
import {
  addElement,
  canAdd,
  deleteElement,
  type MoveDirection,
  movableKey,
  moveByKey,
  moveTo,
  type NewElement,
  removeOverride,
  renameElement,
  setOverride,
  setPlacementSize,
  setProps,
} from "../model/operations.ts";
import { enterPath, hasPath, parentPath, targetAt } from "../model/target.ts";
import type { Change, SpecContext, Target } from "../model/types.ts";

export interface SpecSource {
  document: Editable & { id: string; name: string };
  host: ExpandHost;
  library: WorkspaceContents;
}

/** 하지 못한 일과 그 이유가 있는 곳 */
export type Blocked =
  | { action: "add"; places: DocumentRef[] }
  /** 요소 하나짜리 컴포넌트를 프레임으로 감싸지 못했다 */
  | { action: "wrap"; places: DocumentRef[] }
  | {
      action: "delete";
      check: Exclude<DeletionCheck<ElementReference>, { ok: true }>;
    };

export interface SpecEditor extends SpecContext {
  document: SpecSource["document"];
  /** 고른 요소 전부 */
  selection: readonly ElementPath[];
  /** 하나만 골랐을 때의 그 요소 */
  selected: ElementPath | null;
  target: Target | null;
  select(path: ElementPath | null): void;
  selectMany(paths: readonly ElementPath[]): void;
  /** 바꾼 문서를 적는다. `select`가 있으면 그 요소들을 고른다. */
  commit(
    document: Editable,
    options?: { select?: readonly ElementPath[]; coalesceKey?: string },
  ): void;
  /** 이 컴포넌트에 요소를 더하지 못하면 이유를 알리고 거짓 */
  checkAddition(): boolean;
  block(blocked: Blocked): void;
  /** 선택한 놓은 컴포넌트의 안으로. 들어갔으면 참 */
  enter(hit?: ElementPath | null): boolean;
  up(): void;
  add(element: NewElement): void;
  addable(): AddableComponent[];
  canAdd: boolean;
  remove(): void;
  removeMany(keys: readonly ElementKey[]): void;
  move(direction: MoveDirection): void;
  drop(key: ElementKey, destination: Drop): void;
  /** `coalesceKey`가 같은 동안의 변경은 되돌리기 한 단계다. */
  setProps(props: Record<string, unknown>, coalesceKey?: string): void;
  setOverride<F extends OverrideField>(
    field: F,
    value: Override[F] | undefined,
    coalesceKey?: string,
  ): void;
  /** 놓은 컴포넌트의 크기. null은 원본 값 */
  setPlacedSize(
    size: { width?: Size | null; height?: Size | null },
    coalesceKey?: string,
  ): void;
  rename(name: string, coalesceKey?: string): void;
  removeStale(relative: ElementPath): void;
  endTyping(): void;
  /** 선택과 상관없이 `path`의 요소를 다루는 editor */
  at(path: ElementPath | null): SpecEditor;
  blocked: Blocked | null;
  dismissBlocked(): void;
  /** 캔버스가 그린 자리를 설계의 px로 알려준다. */
  boxes: { current: BoxOf };
}

interface Selection {
  documentId: string;
  paths: readonly ElementPath[];
}

/**
 * 요소 하나뿐인 컴포넌트는 열자마자 그 요소를 선택한 것으로 본다. 페이지는 아무것도
 * 선택하지 않은 때에 페이지의 정보를 보여준다.
 */
function initialPaths(
  { componentId }: ExpandHost,
  { spec }: Editable,
): ElementPath[] {
  const single = Object.keys(spec.elements).length === 1;
  return componentId && single ? [spec.root] : [];
}

interface Tools {
  selectMany(paths: readonly ElementPath[]): void;
  setBlocked(blocked: Blocked | null): void;
  boxes: SpecEditor["boxes"];
  blocked: Blocked | null;
}

function write(document: Editable, coalesceKey?: string): void {
  editDocument(document as AnyDocument, { coalesceKey });
}

function bind(
  source: SpecSource,
  expansion: Expansion,
  selection: readonly ElementPath[],
  tools: Tools,
): SpecEditor {
  const selected = selection.length === 1 ? selection[0] : null;
  const { document, host, library } = source;
  const context = { document, host, library, expansion };
  const target = targetAt(context, selected);
  const ownKey = movableKey(context, target);
  const { selectMany, setBlocked } = tools;
  const select = (path: ElementPath | null) => selectMany(path ? [path] : []);

  const apply = (change: Change<SpecSource["document"]> | null) => {
    if (!change) return;
    write(change.document);
    select(change.select);
  };

  const container = {
    kind: host.componentId ? ("component" as const) : ("page" as const),
    projectId: host.owner,
    id: document.id,
  };

  /** 지우기 직전에 참조를 다시 읽고, 읽은 내용으로 확인한다. 하나라도 못 지우면 모두 둔다. */
  const removeAfterReread = async (keys: readonly ElementKey[]) => {
    await rereadWorkspace();
    const state = getWorkspaceState();
    const fresh = workspaceContents(state);
    const { editing } = state;
    if (!fresh || editing.phase !== "editing") return;
    const current = editing.draft.document as SpecSource["document"];
    if (current.id !== document.id) return;
    for (const key of keys) {
      const check = checkElementDeletion(fresh, container, key);
      if (!check.ok) {
        setBlocked({ action: "delete", check });
        return;
      }
    }
    const change = keys.reduce<Change<SpecSource["document"]>>(
      (last, key) => deleteElement(last.document, key) ?? last,
      { document: current, select: null },
    );
    if (change.document !== current) apply(change);
  };

  const checkAddition = () => {
    if (!host.componentId) return true;
    const check = checkElementAddition(library, {
      projectId: host.owner,
      id: host.componentId,
    });
    if (!check.ok) setBlocked({ action: "add", places: check.places });
    return check.ok;
  };

  return {
    ...context,
    boxes: tools.boxes,
    blocked: tools.blocked,
    selection,
    selected,
    target,
    select,
    selectMany,
    commit(next, { select: paths, coalesceKey } = {}) {
      write(next, coalesceKey);
      if (paths) selectMany(paths);
    },
    checkAddition,
    block: setBlocked,
    enter(hit) {
      const next = enterPath(expansion, selected, hit);
      if (next) select(next);
      return next !== null;
    },
    up: () => select(selected ? parentPath(expansion, selected) : null),
    canAdd: canAdd(context),
    addable: () => listAddableComponents(library, host),
    add(element) {
      if (checkAddition()) apply(addElement(context, selected, element));
    },
    remove() {
      if (ownKey) void removeAfterReread([ownKey]);
    },
    removeMany(keys) {
      if (keys.length > 0) void removeAfterReread(keys);
    },
    move(direction) {
      if (ownKey) apply(moveByKey(context, ownKey, direction));
    },
    drop(key, destination) {
      apply(moveTo(context, key, destination));
    },
    setProps(props, coalesceKey) {
      if (target?.type !== "own") return;
      write(setProps(document, target.key, props), coalesceKey);
    },
    setOverride(field, value, coalesceKey) {
      if (target?.type !== "placement" && target?.type !== "inner") return;
      const relative = target.type === "inner" ? target.relative : "";
      const change = { key: target.key, relative, field, value };
      write(setOverride(document, change), coalesceKey);
    },
    setPlacedSize(size, coalesceKey) {
      if (target?.type !== "placement") return;
      write(setPlacementSize(document, target.key, size), coalesceKey);
    },
    rename(name, coalesceKey) {
      if (!target || target.type === "inner") return;
      write(renameElement(document, target.key, name), coalesceKey);
    },
    removeStale(relative) {
      if (target && target.type !== "inner") {
        write(removeOverride(document, target.key, relative));
      }
    },
    endTyping: endCoalescing,
    at: (path) => bind(source, expansion, path ? [path] : [], tools),
    dismissBlocked: () => setBlocked(null),
  };
}

/** 연 문서 하나를 고치는 화면의 상태. 문서가 없으면 null이다. */
export function useSpecEditor(source: SpecSource | null): SpecEditor | null {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const boxes = useRef<BoxOf>(() => null);
  const { document, host, library } = source ?? {};
  const documentId = document?.id;

  const expansion = useMemo(
    () => (host && library ? expandSpec(library, host) : null),
    [host, library],
  );
  const selectMany = useCallback(
    (paths: readonly ElementPath[]) => {
      if (documentId) setSelection({ documentId, paths });
    },
    [documentId],
  );

  // 다른 문서를 열면 선택을 잊는다. 되돌아와도 처음부터다.
  if (selection && selection.documentId !== documentId) setSelection(null);

  if (!(source && host && expansion && document)) return null;
  const wanted = selection ? selection.paths : initialPaths(host, document);
  // 바꾼 직후에 고른 경로는 다음에 펼친 것에 있다. 없으면 선택하지 않은 것이다.
  const selected = wanted.filter((path) => hasPath(expansion, path));

  return bind(source, expansion, selected, {
    selectMany,
    setBlocked,
    blocked,
    boxes,
  });
}
