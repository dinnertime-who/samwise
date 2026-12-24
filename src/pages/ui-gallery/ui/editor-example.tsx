import { useState } from "react";
import { Icon, IconButton } from "../../../shared/ui";
import { AppShell, type Section } from "../../../widgets/app-shell";
import { ExampleList } from "./example-list";
import { ExamplePanel } from "./example-panel";
import { MoveDialog } from "./move-dialog";
import { TitleMenus } from "./title-menus";

/** 시안의 컴포넌트 편집 화면과 같은 배치를 가짜 내용으로 채운 예. */
export function EditorExample() {
  const [section, setSection] = useState<Section>("components");
  const [moving, setMoving] = useState(false);

  return (
    <>
      <AppShell
        titleCenter={<TitleMenus />}
        titleRight={
          <>
            <span role="status" className="flex items-center gap-1">
              <Icon name="check" size={14} />
              저장됨
            </span>
            <IconButton icon="help" label="도움말" />
          </>
        }
        section={section}
        onSectionChange={setSection}
        list={<ExampleList />}
        panel={<ExamplePanel onMove={() => setMoving(true)} />}
      >
        <DesignedCard />
      </AppShell>
      <MoveDialog open={moving} onClose={() => setMoving(false)} />
    </>
  );
}

// 사용자가 설계한 컴포넌트 자리의 가짜 그림. 앱의 테마를 쓰지 않는다.
function DesignedCard() {
  const field = {
    height: 44,
    border: "1px solid #CBD2DA",
    borderRadius: 8,
    padding: "0 13px",
    color: "#6B7280",
    fontSize: 15,
    lineHeight: "42px",
  };
  return (
    <div className="flex h-full items-center justify-center">
      <div
        className="w-90 shrink-0 bg-background p-6"
        style={{ borderRadius: 12, fontFamily: "system-ui" }}
      >
        <p style={{ fontSize: 22, fontWeight: 700 }}>관리자 로그인</p>
        <p className="mt-5 mb-1.5">이메일</p>
        <div style={field}>name@company.com</div>
        <p className="mt-4 mb-1.5">비밀번호</p>
        <div style={field}>8자 이상</div>
        <div
          className="relative mt-5 flex h-11 items-center justify-center font-semibold text-primary-foreground outline-2 outline-design outline-offset-1"
          style={{ background: "#2563EB", borderRadius: 8, fontSize: 16 }}
        >
          로그인
          <span className="absolute top-20 rounded-sm bg-design px-2 py-0.5 text-xs">
            312 × 44
          </span>
        </div>
      </div>
    </div>
  );
}
