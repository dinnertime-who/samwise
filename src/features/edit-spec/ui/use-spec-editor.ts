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
  setPlacementWidth,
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
  | {
      action: "delete";
      check: Exclude<DeletionCheck<ElementReference>, { ok: true }>;
    };

export interface SpecEditor extends SpecContext {
  document: SpecSource["document"];
  selected: ElementPath | null;
  target: Target | null;
  select(path: ElementPath | null): void;
  /** 선택한 놓은 컴포넌트의 안으로. 들어갔으면 참 */
  enter(hit?: ElementPath | null): boolean;
  up(): void;
  add(element: NewElement): void;
  addable(): AddableComponent[];
  canAdd: boolean;
  remove(): void;
  move(direction: MoveDirection): void;
  drop(key: ElementKey, destination: Drop): void;
  /** `coalesceKey`가 같은 동안의 변경은 되돌리기 한 단계다. */
  setProps(props: Record<string, unknown>, coalesceKey?: string): void;
  setOverride<F extends OverrideField>(
    field: F,
    value: Override[F] | undefined,
    coalesceKey?: string,
  ): void;
  /** 놓은 컴포넌트의 너비. null은 원본 값 */
  setWidth(width: Size | null, coalesceKey?: string): void;
  rename(name: string, coalesceKey?: string): void;
  removeStale(relative: ElementPath): void;
  endTyping(): void;
  /** 선택과 상관없이 `path`의 요소를 다루는 editor */
  at(path: ElementPath | null): SpecEditor;
  blocked: Blocked | null;
  dismissBlocked(): void;
  /** 캔버스가 그린 크기를 설계의 px로 알려준다. */
  sizes: {
    current: (path: ElementPath) => { width: number; height: number } | null;
  };
}

interface Selection {
  documentId: string;
  path: ElementPath | null;
}

/**
 * 요소 하나뿐인 컴포넌트는 열자마자 그 요소를 선택한 것으로 본다. 페이지는 아무것도
 * 선택하지 않은 때에 페이지의 정보를 보여준다.
 */
function initialPath(
  { componentId }: ExpandHost,
  { spec }: Editable,
): ElementPath | null {
  const single = Object.keys(spec.elements).length === 1;
  return componentId && single ? spec.root : null;
}

interface Tools {
  select(path: ElementPath | null): void;
  setBlocked(blocked: Blocked | null): void;
  sizes: SpecEditor["sizes"];
  blocked: Blocked | null;
}

function write(document: Editable, coalesceKey?: string): void {
  editDocument(document as AnyDocument, { coalesceKey });
}

function bind(
  source: SpecSource,
  expansion: Expansion,
  selected: ElementPath | null,
  tools: Tools,
): SpecEditor {
  const { document, host, library } = source;
  const context = { document, host, library, expansion };
  const target = targetAt(context, selected);
  const ownKey = movableKey(context, target);
  const { select, setBlocked } = tools;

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

  /** 지우기 직전에 참조를 다시 읽고, 읽은 내용으로 확인한다. */
  const removeAfterReread = async (key: ElementKey) => {
    await rereadWorkspace();
    const state = getWorkspaceState();
    const fresh = workspaceContents(state);
    const { editing } = state;
    if (!fresh || editing.phase !== "editing") return;
    const current = editing.draft.document as SpecSource["document"];
    if (current.id !== document.id) return;
    const check = checkElementDeletion(fresh, container, key);
    if (!check.ok) setBlocked({ action: "delete", check });
    else apply(deleteElement(current, key));
  };

  return {
    ...context,
    ...tools,
    selected,
    target,
    enter(hit) {
      const next = enterPath(expansion, selected, hit);
      if (next) select(next);
      return next !== null;
    },
    up: () => select(selected ? parentPath(expansion, selected) : null),
    canAdd: canAdd(context),
    addable: () => listAddableComponents(library, host),
    add(element) {
      if (host.componentId) {
        const check = checkElementAddition(library, {
          projectId: host.owner,
          id: host.componentId,
        });
        if (!check.ok) {
          setBlocked({ action: "add", places: check.places });
          return;
        }
      }
      apply(addElement(context, selected, element));
    },
    remove() {
      if (ownKey) void removeAfterReread(ownKey);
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
    setWidth(width, coalesceKey) {
      if (target?.type !== "placement") return;
      write(setPlacementWidth(document, target.key, width), coalesceKey);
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
    at: (path) => bind(source, expansion, path, tools),
    dismissBlocked: () => setBlocked(null),
  };
}

/** 연 문서 하나를 고치는 화면의 상태. 문서가 없으면 null이다. */
export function useSpecEditor(source: SpecSource | null): SpecEditor | null {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const sizes = useRef<SpecEditor["sizes"]["current"]>(() => null);
  const { document, host, library } = source ?? {};
  const documentId = document?.id;

  const expansion = useMemo(
    () => (host && library ? expandSpec(library, host) : null),
    [host, library],
  );
  const select = useCallback(
    (path: ElementPath | null) => {
      if (documentId) setSelection({ documentId, path });
    },
    [documentId],
  );

  // 다른 문서를 열면 선택을 잊는다. 되돌아와도 처음부터다.
  if (selection && selection.documentId !== documentId) setSelection(null);

  if (!(source && host && expansion && document)) return null;
  const wanted = selection ? selection.path : initialPath(host, document);
  // 바꾼 직후에 고른 경로는 다음에 펼친 것에 있다. 없으면 선택하지 않은 것이다.
  const selected = wanted && hasPath(expansion, wanted) ? wanted : null;

  return bind(source, expansion, selected, {
    select,
    setBlocked,
    blocked,
    sizes,
  });
}
