import { z } from "zod";
import { type AnyDocument, documentSchemas } from "./documents.ts";
import type { Spec, SpecElement } from "./elements.ts";

const anyDocumentSchema = z.union(Object.values(documentSchemas));

const sortKeys = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)),
  );

function sortElement(element: SpecElement): SpecElement {
  if (element.type !== "Component") return element;
  const overrides = sortKeys(element.props.overrides);
  return { ...element, props: { ...element.props, overrides } };
}

function sortSpec({ root, elements }: Spec): Spec {
  const sorted = Object.entries(sortKeys(elements)).map(
    ([key, element]) => [key, sortElement(element)] as const,
  );
  return { root, elements: Object.fromEntries(sorted) };
}

/**
 * 같은 내용은 언제나 같은 글자가 된다. 고정 키는 스키마에 적은 순서,
 * Record의 키는 글자 순서다. 형식에 맞지 않는 문서는 쓰지 않고 던진다.
 */
export function serializeDocument(document: AnyDocument): string {
  const parsed = anyDocumentSchema.parse(document);
  const ordered = {
    ...parsed,
    ...("spec" in parsed && { spec: sortSpec(parsed.spec) }),
    ...("elementNames" in parsed && {
      elementNames: sortKeys(parsed.elementNames),
    }),
    ...("elementSettings" in parsed && {
      elementSettings: sortKeys(parsed.elementSettings),
    }),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
