import type { ElementPath } from "../ui-spec/index.ts";
import type { DesignElement } from "./types.ts";

/** 이름을 짓는 데 보는 값. `DesignElement`도 이것이다. */
export type NamedSource = { path: ElementPath; name?: string } & (
  | { type: "Container" }
  | { type: "Text" | "Button"; text: string }
  | { type: "Input"; label: string }
);

const TYPE_NAME: Record<DesignElement["type"], string> = {
  Container: "컨테이너",
  Text: "텍스트",
  Button: "버튼",
  Input: "입력창",
};

function ownName(element: NamedSource): string {
  if (element.name) return element.name;
  let written = "";
  if (element.type === "Input") written = element.label;
  else if (element.type !== "Container") written = element.text;
  return written || TYPE_NAME[element.type];
}

/**
 * 요소를 부르는 이름을 바깥부터 늘어놓는다. 이름이 없는 자리는 글자, 그것도 없으면 종류다.
 * 요소 키는 사람이 읽는 값이 아니어서 쓰지 않는다.
 * `card/button`이면 card 자리와 button의 이름이고, `elements`에 하나도 없으면 비어 있다.
 */
export function elementNameParts(
  elements: readonly NamedSource[],
  path: ElementPath,
): string[] {
  const byPath = new Map(elements.map((element) => [element.path, element]));
  const keys = path.split("/");
  return keys.flatMap((_, index) => {
    const element = byPath.get(keys.slice(0, index + 1).join("/"));
    return element ? [ownName(element)] : [];
  });
}
