import { freeName } from "../../../shared/lib/names.ts";
import {
  createPage,
  type PageDocument,
  type Position,
} from "../../../shared/ui-spec";

export function newPage(
  taken: Iterable<string>,
  position: Position,
): PageDocument {
  return createPage({ name: freeName("새 페이지", taken), position });
}
