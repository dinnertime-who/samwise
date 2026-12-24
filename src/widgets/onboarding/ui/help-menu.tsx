import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Icon, MenuButton, Tour, type TourStep } from "../../../shared/ui";
import {
  closeTour,
  loadOnboarding,
  onboardingStore,
  openChecklist,
  replayTour,
} from "../model/store";
import { ShortcutsDialog } from "./shortcuts-dialog";

/** 아직 만들지 않은 기능은 짚지 않는다. 다섯 걸음을 넘기지 않는다. */
const STEPS: TourStep[] = [
  {
    target: "menu",
    title: "메뉴",
    body: "컴포넌트와 페이지를 오갑니다.",
  },
  {
    target: "list",
    title: "목록",
    body: "+ 버튼으로 새로 만듭니다. 하나를 고르면 가운데에서 봅니다.",
  },
  {
    target: "canvas",
    title: "작업 영역",
    body: "만든 것의 실제 모습을 여기서 봅니다.",
  },
  {
    target: "panel",
    title: "패널",
    body: "선택한 것의 값을 바꿉니다. 페이지 화면에서는 시나리오 목록이 있습니다.",
  },
  {
    target: "titlebar",
    title: "워크스페이스와 프로젝트",
    body: "이름을 눌러 바꿉니다. 이 안내는 오른쪽의 도움말에서 다시 볼 수 있습니다.",
  },
];

/** 위 막대의 도움말 아이콘. 처음 켰을 때의 안내 여정도 여기서 띄운다. */
export function HelpMenu() {
  const first = useStore(onboardingStore, ({ saved }) => saved?.tour === "new");
  const replaying = useStore(onboardingStore, (state) => state.replaying);
  const [shortcuts, setShortcuts] = useState(false);
  useEffect(loadOnboarding, []);

  return (
    <div className="contents text-foreground" data-tauri-drag-region="false">
      <MenuButton
        label="도움말"
        trigger="icon"
        sections={[
          {
            id: "help",
            items: [
              { id: "tour", label: "안내 다시 보기", onSelect: replayTour },
              {
                id: "checklist",
                label: "처음 해 보기 열기",
                onSelect: openChecklist,
              },
              {
                id: "shortcuts",
                label: "키보드로 할 수 있는 일",
                onSelect: () => setShortcuts(true),
              },
            ],
          },
        ]}
      >
        <Icon name="help" />
      </MenuButton>
      {(first || replaying) && (
        <Tour
          steps={STEPS}
          leaveLabel={first ? "다시 보지 않기" : "닫기"}
          onClose={closeTour}
        />
      )}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
    </div>
  );
}
