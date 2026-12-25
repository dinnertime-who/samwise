/** 단계의 페이지에서 가리키는 요소 */
import {
  elementNameParts,
  givenName,
  type NamedSource,
} from "../../../shared/inspection/index.ts";
import {
  type ElementPath,
  expandSpec,
  type Id,
  type PageDocument,
  pageHost,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import {
  type ElementRow,
  elementRows,
  type SpecContext,
} from "../../edit-spec";
import type { NameOf } from "./summary.ts";

const cache = new WeakMap<WorkspaceContents, Map<string, SpecContext>>();

export function pageContext(
  contents: WorkspaceContents,
  page: PageDocument,
  projectId: Id,
): SpecContext {
  const pages = cache.get(contents) ?? new Map<string, SpecContext>();
  cache.set(contents, pages);
  let context = pages.get(page.id);
  if (!context) {
    const host = pageHost(page, projectId);
    const expansion = expandSpec(contents, host);
    context = { document: page, host, expansion, library: contents };
    pages.set(page.id, context);
  }
  return context;
}

export function nameIn(context: SpecContext | null): NameOf {
  const sources = context && namedSources(context);
  return (path) => {
    if (path === null) return "대상 없음";
    if (!sources || !context.expansion.spec.elements[path]) return "없는 요소";
    // 확인 창과 검수 결과가 부르는 이름과 같다.
    return elementNameParts(sources, path).join(" / ");
  };
}

/** 도형과 아이콘은 검수기가 찾지 않으므로 대상이 아니다. */
function namedSources({ expansion }: SpecContext): NamedSource[] {
  return Object.entries(expansion.spec.elements).flatMap(([path, element]) => {
    const base = { path, name: givenName(expansion, path) };
    if (element.type === "Container") return { ...base, type: element.type };
    if (element.type === "Input") {
      return { ...base, type: element.type, label: element.props.label };
    }
    if (element.type !== "Text" && element.type !== "Button") return [];
    return { ...base, type: element.type, text: element.props.text };
  });
}

export interface TargetRow extends ElementRow {
  /** 고른 뒤에 부르는 이름. `label`은 그 이름의 마지막 자리다. */
  name: string;
}

/** 고를 수 있는 요소의 목록 */
export function targetRows(context: SpecContext): TargetRow[] {
  const sources = namedSources(context);
  const known = new Set(sources.map(({ path }) => path));
  const rows = elementRows(context).filter(({ path }) => known.has(path));
  return rows.map((row) => {
    const parts = elementNameParts(sources, row.path);
    return {
      ...row,
      label: parts[parts.length - 1] ?? row.label,
      name: parts.join(" / "),
    };
  });
}

export function inputTypeOf(
  context: SpecContext | null,
  path: ElementPath | null,
): "text" | "email" | "password" | null {
  const element = path ? context?.expansion.spec.elements[path] : undefined;
  return element?.type === "Input" ? element.props.inputType : null;
}
