import type { ComponentFileRef } from "../../../entities/workspace";
import type { ComponentListState } from "../../../shared/api";
import type { IconName } from "../../../shared/ui";
import type { ComponentDocument, Owner } from "../../../shared/ui-spec";

export interface ListItem {
  /** 워크스페이스와 프로젝트의 id가 겹쳐도 다르다. */
  key: string;
  owner: Owner;
  name: string;
  category: string;
  icon: IconName;
  modifiedAt: number;
  /** 열 수 있으면 `ref`, 없으면 `blocked`에 이유가 있다. */
  ref: ComponentFileRef | null;
  blocked?: string;
}

export interface ListGroup {
  id: string;
  title?: string;
  items: ListItem[];
}

export interface Listed {
  groups: ListGroup[];
  blocked: ListItem[];
}

const ICONS = {
  Text: "text",
  Button: "button",
  Input: "input",
  Container: "group",
  Component: "group",
} as const;

/** 맨 바깥 요소의 종류. 여러 요소면 묶음이다. */
export function iconOf({ spec }: ComponentDocument): IconName {
  const root = spec.elements[spec.root];
  if (!root || Object.keys(spec.elements).length > 1) return "group";
  return ICONS[root.type];
}

export const tagOf = (owner: Owner) =>
  owner === null ? "워크스페이스" : "프로젝트";

/** 새 컴포넌트의 기본 분류. 분류순에서 이 차례로 먼저 온다. */
export const DEFAULT_CATEGORIES = ["글자", "버튼", "입력", "묶음"];

const compare = (a: string, b: string) =>
  a.localeCompare(b, "ko", { numeric: true });

function rank(category: string): number {
  if (category === "") return DEFAULT_CATEGORIES.length + 1;
  const at = DEFAULT_CATEGORIES.indexOf(category);
  return at < 0 ? DEFAULT_CATEGORIES.length : at;
}

/** 분류 이름의 차례. 분류가 빈 것은 맨 끝이다. */
export function sortCategories(categories: Iterable<string>): string[] {
  return [...new Set(categories)].sort(
    (a, b) => rank(a) - rank(b) || compare(a, b),
  );
}

const byName = (a: ListItem, b: ListItem) => compare(a.name, b.name);

function group(items: ListItem[], sort: ComponentListState["sort"]) {
  if (items.length === 0) return [];
  if (sort === "name") return [{ id: "all", items: [...items].sort(byName) }];
  if (sort === "modified") {
    const recent = [...items].sort(
      (a, b) => b.modifiedAt - a.modifiedAt || byName(a, b),
    );
    return [{ id: "all", items: recent }];
  }
  return sortCategories(items.map((item) => item.category)).map((category) => ({
    id: `category:${category}`,
    title: category || "분류 없음",
    items: items.filter((item) => item.category === category).sort(byName),
  }));
}

const inScope = (owner: Owner, scope: ComponentListState["scope"]) =>
  scope === "all" || (scope === "workspace") === (owner === null);

/** 소속 필터와 검색어에 맞는 것을 정렬한다. 열 수 없는 것은 따로 둔다. */
export function arrange(
  items: ListItem[],
  { scope, sort, query }: ComponentListState & { query: string },
): Listed {
  const wanted = query.trim().normalize().toLowerCase();
  const found = items.filter(
    (item) =>
      inScope(item.owner, scope) &&
      item.name.normalize().toLowerCase().includes(wanted),
  );
  return {
    groups: group(
      found.filter((item) => item.ref),
      sort,
    ),
    blocked: found.filter((item) => !item.ref).sort(byName),
  };
}
