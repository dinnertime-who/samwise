import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "./button";

type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  /** 취소 뒤에 놓는 버튼. Button 은 size="lg" 를 쓴다. */
  actions?: ReactNode;
  /** 닫는 버튼의 이름 */
  cancelLabel?: string;
  width?: 400 | 440;
};

/**
 * 확인 창과 설정 창. 처음 초점은 안에서 data-autofocus 를 준 요소,
 * 없으면 취소 버튼이다. Esc 는 onClose 를 부른다.
 */
export function Dialog({
  open,
  title,
  onClose,
  children,
  actions,
  cancelLabel = "취소",
  width = 400,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    dialog.showModal();
    const first =
      dialog.querySelector<HTMLElement>("[data-autofocus]") ??
      dialog.querySelector<HTMLElement>("[data-cancel]");
    first?.focus();
    // close() 는 열기 전에 초점이 있던 요소로 초점을 돌려준다.
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // 창 뒤의 캔버스가 Space를 옮기기 키로 받으면 창 안에서 굴릴 수 없다.
      onKeyDown={(event) => event.key === " " && event.stopPropagation()}
      // 브라우저가 스스로 닫은 경우에도 상태를 맞춘다.
      onClose={() => open && !ref.current?.open && onClose()}
      style={{ width }}
      className="m-auto max-w-[calc(100vw-32px)] rounded-box bg-panel px-5 pt-4.5 pb-4 text-ink"
    >
      {open && (
        <>
          <h2 id={titleId} className="mb-2 font-semibold text-title">
            {title}
          </h2>
          {children}
          <div className="mt-4 flex justify-end gap-2">
            <Button size="lg" data-cancel onClick={onClose}>
              {cancelLabel}
            </Button>
            {actions}
          </div>
        </>
      )}
    </dialog>
  );
}
