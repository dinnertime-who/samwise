import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "./button";

export type TourStep = {
  /** 짚을 요소의 `data-tour` 값 */
  target: string;
  title: string;
  body: string;
};

type Box = { left: number; top: number; width: number; height: number };

const CARD_WIDTH = 288;
const GAP = 12;
const EDGE = 8;

function elementOf(target: string): HTMLElement | null {
  const element = document.querySelector<HTMLElement>(
    `[data-tour="${target}"]`,
  );
  return element?.getClientRects().length ? element : null;
}

const clamp = (value: number, max: number) =>
  Math.max(EDGE, Math.min(value, max - EDGE));

/** 짚는 자리의 오른쪽, 왼쪽, 아래 순으로 들어갈 곳에 두고, 없으면 그 안의 아래에 둔다. */
function placeCard(at: Box, height: number) {
  const { innerWidth, innerHeight } = window;
  const top = clamp(at.top, innerHeight - height);
  const right = at.left + at.width + GAP;
  if (right + CARD_WIDTH <= innerWidth - EDGE) return { left: right, top };
  const left = at.left - GAP - CARD_WIDTH;
  if (left >= EDGE) return { left, top };
  const under = at.top + at.height + GAP;
  const x = clamp(at.left, innerWidth - CARD_WIDTH);
  if (under + height <= innerHeight - EDGE) return { left: x, top: under };
  return {
    left: clamp(at.left + at.width - CARD_WIDTH - GAP, innerWidth - CARD_WIDTH),
    top: clamp(at.top + at.height - height - GAP, innerHeight - height),
  };
}

/** WebKit은 모달 `dialog`의 끝에서 Tab을 누르면 초점이 밖으로 나간다. */
function cycleFocus(card: HTMLElement | null, backward: boolean): void {
  const buttons = [...(card?.querySelectorAll("button") ?? [])];
  const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const to = from + (backward ? -1 : 1);
  buttons[from < 0 ? 0 : (to + buttons.length) % buttons.length]?.focus();
}

/**
 * 화면의 자리를 차례로 짚는다. 화면에 없는 자리의 걸음은 뺀다. 모달 `dialog`라 초점이 안에
 * 머물고, 닫히면 열기 전의 요소로 돌아간다. 마치기, `leaveLabel` 버튼, Esc는
 * 모두 `onClose`다.
 */
export function Tour({
  steps,
  leaveLabel,
  onClose,
}: {
  steps: TourStep[];
  /** 끝까지 보지 않고 닫는 버튼의 이름 */
  leaveLabel: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const [shown] = useState(() =>
    steps.filter((step) => elementOf(step.target)),
  );
  const [index, setIndex] = useState(0);
  const [at, setAt] = useState<Box | null>(null);
  const [height, setHeight] = useState(0);
  const step = shown[index];
  const last = index === shown.length - 1;

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!step) {
      close.current();
      return;
    }
    if (!element.open) element.showModal();
  }, [step]);
  // 카드는 자리를 잰 뒤에 나오고, '이전'은 첫 걸음에서 사라진다. 초점이 카드 밖이면 옮긴다.
  useEffect(() => {
    if (at && !card.current?.contains(document.activeElement)) {
      next.current?.focus();
    }
  });
  useEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);

  useLayoutEffect(() => {
    if (!step) return;
    const measure = () => {
      const rect = elementOf(step.target)?.getBoundingClientRect();
      if (rect) setAt(rect);
      setHeight(card.current?.offsetHeight ?? 0);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [step]);

  const move = (by: number) =>
    setIndex((now) => Math.max(0, Math.min(now + by, shown.length - 1)));

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Tab") cycleFocus(card.current, event.shiftKey);
        else if (event.key === "ArrowRight") move(1);
        else if (event.key === "ArrowLeft") move(-1);
        else return;
        event.preventDefault();
      }}
      data-tauri-drag-region="false"
      className="fixed inset-0 m-0 size-full max-h-none max-w-none select-none bg-transparent p-0 text-sm text-foreground backdrop:bg-transparent"
    >
      {step && at && (
        <>
          <svg aria-hidden="true" className="absolute inset-0 size-full">
            <path
              fillRule="evenodd"
              className="fill-scrim/32"
              d={`M0 0H${window.innerWidth}V${window.innerHeight}H0Z M${at.left} ${at.top}h${at.width}v${at.height}h${-at.width}Z`}
            />
          </svg>
          <div
            aria-hidden="true"
            className="absolute border-2 border-design"
            style={{
              left: at.left,
              top: at.top,
              width: at.width,
              height: at.height,
            }}
          />
          <div
            ref={card}
            className="absolute rounded-xl border border-border bg-background shadow-lg px-4 pt-3 pb-3"
            style={{ width: CARD_WIDTH, ...placeCard(at, height) }}
          >
            <div aria-live="polite">
              <p className="text-xs text-muted-foreground">
                {index + 1} / {shown.length}
              </p>
              <h2 id={titleId} className="font-semibold text-base">
                {step.title}
              </h2>
              <p id={bodyId} className="mt-1 break-keep">
                {step.body}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button variant="text" onClick={onClose}>
                {leaveLabel}
              </Button>
              <span className="flex-1" />
              {index > 0 && <Button onClick={() => move(-1)}>이전</Button>}
              <Button
                ref={next}
                variant="primary"
                onClick={() => (last ? onClose() : move(1))}
              >
                {last ? "마치기" : "다음"}
              </Button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
