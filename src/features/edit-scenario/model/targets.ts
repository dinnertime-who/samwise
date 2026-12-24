/** 단계의 페이지에서 가리키는 요소 */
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
  pathName,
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
  return (path) => {
    if (path === null) return "대상 없음";
    if (!context?.expansion.spec.elements[path]) return "없는 요소";
    return pathName(context, path);
  };
}

/** 고를 수 있는 요소의 목록 */
export function targetRows(context: SpecContext): ElementRow[] {
  return elementRows(context);
}

export function inputTypeOf(
  context: SpecContext | null,
  path: ElementPath | null,
): "text" | "email" | "password" | null {
  const element = path ? context?.expansion.spec.elements[path] : undefined;
  return element?.type === "Input" ? element.props.inputType : null;
}
