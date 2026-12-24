import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useWorkspace, workspaceContents } from "../../../entities/workspace";
import type { ComponentListState } from "../../../shared/api";
import {
  Button,
  EmptyState,
  Icon,
  IconButton,
  PanelHeader,
  Select,
  Tag,
  TextInput,
  Tree,
  Truncate,
} from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { listItems } from "../model/items";
import { arrange, type ListItem, tagOf } from "../model/list";
import { changeListState, libraryStore, loadListState } from "../model/store";
import { NewComponentMenu } from "./new-component-menu";

const FILTERS: { value: ComponentListState["scope"]; label: string }[] = [
  { value: "all", label: "소속: 모두" },
  { value: "workspace", label: "워크스페이스" },
  { value: "project", label: "이 프로젝트" },
];

const SORTS: { value: ComponentListState["sort"]; label: string }[] = [
  { value: "category", label: "분류순" },
  { value: "name", label: "이름순" },
  { value: "modified", label: "최근 수정순" },
];

function SearchInput({
  query,
  onChange,
  onClose,
}: {
  query: string;
  onChange: (query: string) => void;
  onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="px-4 pb-1.5">
      <TextInput
        ref={input}
        aria-label="컴포넌트 찾기"
        placeholder="이름으로 찾기"
        value={query}
        onChange={onChange}
        onKeyDown={(event) => {
          // 조합 중의 Esc는 글자 조합만 끝낸다.
          if (event.key !== "Escape" || event.keyCode === 229) return;
          event.preventDefault();
          onClose();
        }}
      />
    </div>
  );
}

/** 열 수 없는 컴포넌트와 그 이유 */
function Blocked({ items }: { items: ListItem[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h3 className="px-4 pt-3 pb-1 text-label text-sub">열 수 없음</h3>
      <ul aria-label="열 수 없는 컴포넌트">
        {items.map((item) => (
          <li key={item.key} className="mx-2 flex gap-2 px-2 py-1">
            <Icon name="close" className="mt-0.5 text-actual" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Truncate text={item.name} className="flex-1" />
                <Tag>{tagOf(item.owner)}</Tag>
              </div>
              <p className="break-keep text-label text-sub [overflow-wrap:anywhere]">
                {item.blocked}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ComponentList({
  openId,
  onOpen,
}: {
  openId: Id | null;
  onOpen: (ref: NonNullable<ListItem["ref"]>) => void;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const list = useStore(libraryStore, (state) => state.list);
  /** null이면 찾기 칸을 닫았다. */
  const [query, setQuery] = useState<string | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  useEffect(loadListState, []);

  if (view.phase !== "open" || !contents) return null;
  const items = listItems(view.session, contents);
  const names = items.map((item) => item.name);
  const { groups, blocked } = arrange(items, { ...list, query: query ?? "" });
  const shown = groups.flatMap((group) => group.items);

  const closeSearch = () => {
    setQuery(null);
    searchButton.current?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader
        title="컴포넌트"
        actions={
          <>
            <IconButton
              ref={searchButton}
              icon="search"
              label="찾기"
              aria-expanded={query !== null}
              onClick={() => setQuery(query === null ? "" : null)}
            />
            <NewComponentMenu
              trigger="icon"
              names={names}
              onCreate={() => setQuery(null)}
            />
          </>
        }
      />
      {query !== null && (
        <SearchInput query={query} onChange={setQuery} onClose={closeSearch} />
      )}
      {items.length === 0 ? (
        <EmptyState
          description="아직 컴포넌트가 없습니다."
          action={<NewComponentMenu trigger="primary" names={names} />}
        />
      ) : (
        <>
          <div className="flex gap-1.5 px-4 pb-0.5">
            <Select
              label="소속 필터"
              size="sm"
              icon="filter"
              value={list.scope}
              options={FILTERS}
              onChange={(scope) => changeListState({ scope })}
            />
            <Select
              label="정렬"
              size="sm"
              icon="sort"
              value={list.sort}
              options={SORTS}
              onChange={(sort) => changeListState({ sort })}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            {shown.length === 0 && blocked.length === 0 && (
              <EmptyState
                description="맞는 항목 없음"
                action={
                  <Button
                    onClick={() => {
                      setQuery(null);
                      changeListState({ scope: "all" });
                    }}
                  >
                    검색어와 필터 지우기
                  </Button>
                }
              />
            )}
            <Tree
              label="컴포넌트"
              groups={groups.map((group) => ({
                id: group.id,
                title: group.title,
                items: group.items.map((item) => ({
                  id: item.key,
                  label: item.name,
                  icon: item.icon,
                  tag: tagOf(item.owner),
                })),
              }))}
              openId={shown.find((item) => item.ref?.id === openId)?.key}
              onOpen={(key) => {
                const ref = shown.find((item) => item.key === key)?.ref;
                if (ref) onOpen(ref);
              }}
            />
            <Blocked items={blocked} />
          </div>
        </>
      )}
    </div>
  );
}
