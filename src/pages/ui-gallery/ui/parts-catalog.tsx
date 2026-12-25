import { type ReactNode, useState } from "react";
import {
  Button,
  Dialog,
  EmptyState,
  ICON_NAMES,
  Icon,
  IconButton,
  Notice,
  NumberField,
  Segmented,
  Tag,
  Truncate,
} from "../../../shared/ui";

const REASON = "검수 중에는 바꿀 수 없습니다";

const SIDES = [
  { value: "left", label: "왼쪽" },
  { value: "center", label: "가운데" },
  { value: "right", label: "오른쪽", disabledReason: "입력창에서만 고릅니다" },
] as const;

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="border-border border-b px-6 py-4">
      <h2 className="mb-3 font-semibold text-xs text-muted-foreground">
        {name}
      </h2>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

/** 편집 예에 나오지 않는 부품과 상태를 모은다. */
export function PartsCatalog() {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<(typeof SIDES)[number]["value"]>("center");
  const [count, setCount] = useState(8);

  return (
    <main className="h-full overflow-y-auto">
      <p className="px-6 pt-4 font-bold text-2xl">Samwise</p>
      <p className="px-6 pb-2">
        <a className="text-design underline" href="?ui=editor">
          컴포넌트 편집 배치 예 열기
        </a>{" "}
        <a className="text-design underline" href="?ui=scenario">
          시나리오 편집 배치 예 열기
        </a>
      </p>
      <Part name="버튼">
        <Button variant="primary" icon="plus">
          워크스페이스 추가
        </Button>
        <Button>폴더 찾기</Button>
        <Button icon="plus">행동 추가</Button>
        <Button size="sm">편집</Button>
        <Button variant="text">프로젝트 지우기</Button>
        <IconButton icon="target" label="대상 고르기" />
        <Button variant="primary" disabledReason={REASON}>
          검수 시작
        </Button>
        <Button disabledReason={REASON}>프로젝트 바꾸기</Button>
        <IconButton icon="plus" label="추가" disabledReason={REASON} />
        <Button disabled>비활성</Button>
      </Part>
      <Part name="전환 버튼과 숫자 입력칸">
        <span className="w-60">
          <Segmented
            label="글자 정렬"
            value={side}
            options={SIDES}
            onChange={setSide}
          />
        </span>
        <span className="w-24">
          <NumberField
            label="둥글기"
            value={count}
            min={0}
            max={999}
            onCommit={setCount}
          />
        </span>
        <Tag>워크스페이스</Tag>
        <Tag>프로젝트</Tag>
      </Part>
      <Part name="긴 이름">
        <button type="button" className="flex w-40 rounded-md">
          <Truncate text="비밀번호를 잊은 사용자를 위한 안내 카드" />
        </button>
        <button type="button" className="flex w-40 rounded-md">
          <Truncate text="대시보드 카드 / 최근 활동 / 기본 버튼" keep="end" />
        </button>
      </Part>
      <Part name="알림 줄">
        <div className="w-full">
          <Notice
            tone="error"
            message="저장 못 함: 폴더에 쓸 권한이 없습니다. 폴더 권한을 확인하세요."
            actions={
              <>
                <Button size="sm">다시 시도</Button>
                <Button size="sm">저장하지 않고 바꾸기</Button>
              </>
            }
          />
          <Notice message="Chromium 을 내려받았습니다." />
        </div>
      </Part>
      <Part name="빈 화면">
        <div className="w-80 bg-canvas">
          <EmptyState
            description="아직 만든 페이지가 없습니다."
            action={<Button variant="primary">첫 페이지 만들기</Button>}
          />
        </div>
      </Part>
      <Part name="확인 창">
        <Button onClick={() => setOpen(true)}>확인 창 열기</Button>
        <Dialog
          open={open}
          title="프로젝트 설정"
          width={440}
          cancelLabel="닫기"
          onClose={() => setOpen(false)}
        >
          <p className="mb-2 text-muted-foreground">
            Esc 는 숫자 입력칸의 고치던 값을 먼저 되돌리고, 다음에 창을 닫는다.
          </p>
          <NumberField label="페이지 수" value={count} onCommit={setCount} />
        </Dialog>
      </Part>
      <Part name="아이콘">
        {ICON_NAMES.map((name) => (
          <span key={name} className="flex w-20 flex-col items-center gap-1">
            <Icon name={name} size={20} />
            <span className="text-2xs text-muted-foreground">{name}</span>
          </span>
        ))}
      </Part>
    </main>
  );
}
