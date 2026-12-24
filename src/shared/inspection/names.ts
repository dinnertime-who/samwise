import type { ElementPath } from "../ui-spec/index.ts";
import type { DesignElement } from "./types.ts";

function ownName(element: DesignElement, key: string): string {
  if (element.name) return element.name;
  if (element.type === "Input") return element.label || key;
  return "text" in element ? element.text || key : key;
}

/**
 * 요소를 부르는 이름을 바깥부터 늘어놓는다. 이름이 없는 자리는 글자나 키다.
 * `card/button`이면 card 자리와 button의 이름이고, `elements`에 하나도 없으면 비어 있다.
 */
export function elementNameParts(
  elements: readonly DesignElement[],
  path: ElementPath,
): string[] {
  const byPath = new Map(elements.map((element) => [element.path, element]));
  const keys = path.split("/");
  return keys.flatMap((key, index) => {
    const element = byPath.get(keys.slice(0, index + 1).join("/"));
    return element ? [ownName(element, key)] : [];
  });
}
