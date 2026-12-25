import { useState } from "react";
import { Icon, MenuButton, type MenuSection } from "../../../shared/ui";
import type { BaseElement } from "../../../shared/ui-spec";
import { TYPE_ICON, TYPE_LABEL } from "../lib/labels.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

const BASE: Exclude<BaseElement["type"], "Icon">[] = [
  "Container",
  "Rectangle",
  "Ellipse",
  "Line",
  "Text",
  "Button",
  "Input",
];

function sections(editor: SpecEditor): MenuSection[] {
  const components = editor.addable().map(({ component, blocked }) => ({
    id: component.document.id,
    label: component.document.name,
    hint: component.owner === null ? "워크스페이스" : "프로젝트",
    disabledReason: blocked && "이 컴포넌트가 자기 자신을 담게 됩니다",
    onSelect: () =>
      editor.add({ type: "Component", componentId: component.document.id }),
  }));
  return [
    {
      id: "base",
      title: "기본 요소",
      items: BASE.map((type) => ({
        id: type,
        label: TYPE_LABEL[type],
        icon: TYPE_ICON[type],
        onSelect: () => editor.add({ type }),
      })),
    },
    ...(components.length
      ? [{ id: "components", title: "컴포넌트", items: components }]
      : []),
  ];
}

/** 목록 끝의 '요소 추가' */
export function AddElementMenu({ editor }: { editor: SpecEditor }) {
  // 넣을 수 있는 컴포넌트를 찾으려면 안을 모두 펼쳐야 해, 메뉴를 열려 할 때만 만든다.
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 버튼이 받는 초점과 포인터를 함께 본다
    <div onPointerEnter={want} onFocus={want}>
      <MenuButton
        label="요소 추가"
        trigger="row"
        sections={wanted ? sections(editor) : []}
      >
        <Icon name="plus" />
        요소 추가
      </MenuButton>
    </div>
  );
}
