import type { IconName } from "../../../shared/ui";
import {
  type BaseElementType,
  type ComponentDocument,
  createComponent,
} from "../../../shared/ui-spec";

export const NEW_KINDS: {
  type: BaseElementType;
  label: string;
  name: string;
  category: string;
  icon: IconName;
}[] = [
  {
    type: "Text",
    label: "텍스트",
    name: "새 텍스트",
    category: "글자",
    icon: "text",
  },
  {
    type: "Button",
    label: "버튼",
    name: "새 버튼",
    category: "버튼",
    icon: "button",
  },
  {
    type: "Input",
    label: "입력창",
    name: "새 입력창",
    category: "입력",
    icon: "input",
  },
  {
    type: "Container",
    label: "묶음",
    name: "새 묶음",
    category: "묶음",
    icon: "group",
  },
];

/** 같은 이름이 있으면 뒤에 2부터 번호를 붙인다. */
export function freeName(base: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  let name = base;
  for (let next = 2; names.has(name); next += 1) name = `${base} ${next}`;
  return name;
}

export function newComponent(
  type: BaseElementType,
  taken: Iterable<string>,
): ComponentDocument {
  const kind = NEW_KINDS.find((item) => item.type === type);
  if (!kind) throw new Error(`만들 수 없는 종류입니다: ${type}`);
  return createComponent({
    type,
    name: freeName(kind.name, taken),
    category: kind.category,
  });
}
