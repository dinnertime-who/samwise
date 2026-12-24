import {
  compareNames,
  matchesQuery,
  sortCategories,
} from "../../../shared/lib/names.ts";
import type { Id, PageDocument } from "../../../shared/ui-spec";

export interface PageGroup {
  id: string;
  title: string;
  items: { id: Id; name: string }[];
}

export const shownName = (name: string) => name || "이름 없음";

/** 검색어에 맞는 페이지를 분류별로 이름순으로 둔다. */
export function arrangePages(
  pages: readonly PageDocument[],
  query: string,
): PageGroup[] {
  const found = pages.filter((page) =>
    matchesQuery(shownName(page.name), query),
  );
  return sortCategories(found.map((page) => page.category)).map((category) => ({
    id: `category:${category}`,
    title: category || "분류 없음",
    items: found
      .filter((page) => page.category === category)
      .map((page) => ({ id: page.id, name: shownName(page.name) }))
      .sort((a, b) => compareNames(a.name, b.name)),
  }));
}
