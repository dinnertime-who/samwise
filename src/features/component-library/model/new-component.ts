import { freeName } from "../../../shared/lib/names.ts";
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
    type: "Container",
    label: "빈 프레임",
    name: "새 컴포넌트",
    category: "묶음",
    icon: "frame",
  },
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
];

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
