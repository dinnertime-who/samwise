import { createComponentFile } from "../../../entities/workspace";
import { Icon, MenuButton } from "../../../shared/ui";
import type { BaseElementType } from "../../../shared/ui-spec";
import { NEW_KINDS, newComponent } from "../model/new-component";
import { changeListState, libraryStore } from "../model/store";

async function create(type: BaseElementType, names: string[]) {
  const ref = await createComponentFile(newComponent(type, names));
  if (!ref) return;
  // 만든 것이 목록에 보여야 한다.
  if (libraryStore.getState().list.scope === "workspace") {
    changeListState({ scope: "all" });
  }
  // 빈 프레임은 만들자마자 그리기 시작하므로, 도구의 단축키를 이름 칸이 받지 않게 한다.
  if (type !== "Container") libraryStore.setState({ naming: ref.id });
}

export function NewComponentMenu({
  trigger,
  names,
  onCreate,
}: {
  trigger: "icon" | "primary";
  /** 이미 있는 이름 */
  names: string[];
  onCreate?: () => void;
}) {
  const empty = trigger === "primary";
  return (
    <MenuButton
      label={empty ? "첫 컴포넌트 만들기" : "새 컴포넌트"}
      trigger={trigger}
      sections={[
        {
          id: "kinds",
          items: NEW_KINDS.map(({ type, label, icon }) => ({
            id: type,
            label,
            icon,
            onSelect: () => {
              onCreate?.();
              create(type, names);
            },
          })),
        },
      ]}
    >
      {empty ? "첫 컴포넌트 만들기" : <Icon name="plus" />}
    </MenuButton>
  );
}
