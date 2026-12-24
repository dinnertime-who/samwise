import { useState } from "react";
import {
  Button,
  Field,
  IconButton,
  PanelHeader,
  PanelSection,
  Segmented,
  Select,
} from "../../../shared/ui";
import { AppShell } from "../../../widgets/app-shell";
import { TitleMenus } from "./title-menus";

const MODES = [
  { value: "edit", label: "편집" },
  { value: "play", label: "재생" },
  { value: "result", label: "결과" },
] as const;

const PAGES = [{ value: "dashboard", label: "대시보드" }];

/** 시안의 시나리오 편집 화면처럼 목록 없이 화면 제목줄을 두는 배치의 예. */
export function ScenarioExample() {
  const [mode, setMode] = useState<(typeof MODES)[number]["value"]>("edit");

  return (
    <AppShell
      titleCenter={<TitleMenus />}
      section="pages"
      header={
        <div className="grid w-full grid-cols-[1fr_240px_1fr] items-center">
          <div className="flex items-center gap-2.5">
            <IconButton icon="back" label="페이지로 돌아가기" />
            <h2 className="truncate font-semibold text-title">관리자 로그인</h2>
          </div>
          <span className="w-full">
            <Segmented
              label="화면 전환"
              value={mode}
              options={MODES}
              onChange={setMode}
            />
          </span>
          <div className="flex items-center justify-end gap-3">
            <p className="text-right text-label text-sub">
              <span className="block text-ink">localhost:3000</span>
              프로젝트 주소
            </p>
            <Button variant="primary" size="lg">
              검수 시작
            </Button>
          </div>
        </div>
      }
      panel={
        <>
          <PanelHeader title="로그인에서 대시보드로" />
          <PanelSection title="행동">
            <Button icon="plus">행동 추가</Button>
          </PanelSection>
          <PanelSection>
            <Field label="다음 페이지">
              <Select
                label="다음 페이지"
                value="dashboard"
                options={PAGES}
                onChange={() => {}}
              />
            </Field>
          </PanelSection>
          <PanelSection>
            <Button variant="text">연결 지우기</Button>
          </PanelSection>
        </>
      }
    >
      <div className="p-4">
        <Button icon="plus">페이지 놓기</Button>
      </div>
    </AppShell>
  );
}
