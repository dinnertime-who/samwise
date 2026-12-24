import { type KeyboardEvent, useRef, useState } from "react";
import {
  brokenFiles,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { rovingKeyOf } from "../../../shared/lib/use-roving-focus";
import {
  BlockedList,
  Button,
  EmptyState,
  IconButton,
  PanelHeader,
  SearchInput,
  Tree,
} from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { arrangePages } from "../model/list";
import { createNewPage, type PageCreation } from "./create-page";

const keyOf = (target: EventTarget) => rovingKeyOf(target as Element);

export function PageList({
  selectedId,
  onSelect,
  onOpen,
  onDelete,
  ...creation
}: PageCreation & {
  selectedId: Id | null;
  /** `keyboard`면 Enter 로 골랐다. */
  onSelect: (id: Id, options: { keyboard: boolean }) => void;
  onOpen: (id: Id) => void;
  onDelete: (id: Id) => void;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  /** null이면 찾기 칸을 닫았다. */
  const [query, setQuery] = useState<string | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const keyboard = useRef(false);

  if (view.phase !== "open" || !contents) return null;
  const { session } = view;
  const pages =
    contents.projects.find((project) => project.id === session.projectId)
      ?.pages ?? [];
  const groups = arrangePages(pages, query ?? "");
  const blocked = brokenFiles(session)
    .filter(
      ({ file }) =>
        file.kind === "page" && file.projectId === session.projectId,
    )
    .map(({ file, where, why }) => ({
      key: where,
      name: file.id ? `${file.id}.json` : where,
      reason: why,
    }));

  const closeSearch = () => {
    setQuery(null);
    searchButton.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    keyboard.current = event.key === "Enter";
    const id = keyOf(event.target);
    if (id && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      onDelete(id);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader
        title="페이지"
        actions={
          <>
            <IconButton
              ref={searchButton}
              icon="search"
              label="찾기"
              aria-expanded={query !== null}
              onClick={() => setQuery(query === null ? "" : null)}
            />
            <IconButton
              icon="plus"
              label="새 페이지"
              onClick={() => {
                setQuery(null);
                createNewPage(pages, creation);
              }}
            />
          </>
        }
      />
      {query !== null && (
        <SearchInput
          label="페이지 찾기"
          query={query}
          onChange={setQuery}
          onClose={closeSearch}
        />
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: 안의 항목에서 올라온 입력을 본다 */}
      <div
        className="min-h-0 flex-1 overflow-y-auto pb-2"
        onKeyDown={onKeyDown}
        onPointerDown={() => {
          keyboard.current = false;
        }}
        onDoubleClick={(event) => {
          const item = (event.target as Element).closest("[role=treeitem]");
          const id = item && keyOf(item);
          if (id) onOpen(id);
        }}
      >
        {query !== null && groups.length === 0 && blocked.length === 0 && (
          <EmptyState
            description="맞는 항목 없음"
            action={
              <Button onClick={() => setQuery(null)}>
                검색어와 필터 지우기
              </Button>
            }
          />
        )}
        <Tree
          label="페이지"
          groups={groups.map((group) => ({
            ...group,
            items: group.items.map((item) => ({
              id: item.id,
              label: item.name,
              icon: "page" as const,
            })),
          }))}
          selectedId={selectedId ?? undefined}
          onOpen={(id) => onSelect(id, { keyboard: keyboard.current })}
        />
        <BlockedList label="열 수 없는 페이지" items={blocked} />
      </div>
    </div>
  );
}
