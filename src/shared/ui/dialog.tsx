import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import {
  DialogContent,
  DialogFooter,
  Dialog as DialogRoot,
  DialogTitle,
} from "#kit/dialog";
import { takenByComposition } from "../lib/composing";
import { Button, IconButton } from "./button";

/** 막을 눌러도 초점이 창에 남게 한다. 빠져나가면 Esc와 Tab이 창에 오지 않는다. */
function keepFocus(event: MouseEvent) {
  const target = event.target as Element;
  if (target.closest("[data-slot=dialog-overlay]")) event.preventDefault();
}

/**
 * 화면을 막는 창의 틀. Esc는 `onClose`를 부르고, 바깥을 눌러서는 닫히지 않아 적던 것을 잃지
 * 않는다. 닫히면 열기 전의 요소로 초점을 돌려준다.
 */
export function Modal({
  open = true,
  onClose,
  firstFocus,
  children,
  ...rest
}: Omit<ComponentProps<typeof DialogContent>, "onKeyDown"> & {
  open?: boolean;
  onClose: () => void;
  /** 처음 초점을 받을 요소를 창 안에서 찾는다. */
  firstFocus: (content: HTMLElement) => HTMLElement | null;
}) {
  const content = useRef<HTMLDivElement>(null);
  const before = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    document.addEventListener("mousedown", keepFocus);
    return () => document.removeEventListener("mousedown", keepFocus);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    // 창에서 연 고르기 목록의 키도 React를 따라 여기로 올라온다.
    if (!content.current?.contains(event.target as Node)) return;
    // 창 뒤의 캔버스가 Space를 옮기기 키로 받으면 창 안에서 굴릴 수 없다.
    if (event.key === " ") event.stopPropagation();
    if (event.key !== "Escape") return;
    if (takenByComposition(event)) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  return (
    <DialogRoot open={open}>
      <DialogContent
        {...rest}
        ref={content}
        aria-describedby={undefined}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          before.current = document.activeElement;
          const box = content.current;
          if (box) (firstFocus(box) ?? box).focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // 닫으면서 다른 곳으로 옮긴 초점은 빼앗지 않는다.
          if (document.activeElement !== document.body) return;
          if (before.current instanceof HTMLElement) before.current.focus();
        }}
        // Radix는 안쪽 입력칸보다 먼저 Esc를 받는다. 고치던 글자를 되돌리는 Esc에 창이
        // 닫히지 않도록 아래의 onKeyDown에서 닫는다. 이 Esc는 늘 defaultPrevented 이므로
        // 입력칸은 stopPropagation 으로 자기가 쓴 Esc를 알린다.
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        {children}
      </DialogContent>
    </DialogRoot>
  );
}

export { DialogTitle };

const WIDTH = { 400: "sm:max-w-[400px]", 440: "sm:max-w-[440px]" };

type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  /** 취소 뒤에 놓는 버튼 */
  actions?: ReactNode;
  /** 닫는 버튼의 이름 */
  cancelLabel?: string;
  width?: keyof typeof WIDTH;
};

/**
 * 확인 창과 설정 창. 처음 초점은 안에서 data-autofocus 를 준 요소,
 * 없으면 취소 버튼이다.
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
  return (
    <Modal
      open={open}
      onClose={onClose}
      firstFocus={(content) =>
        content.querySelector<HTMLElement>("[data-autofocus]") ??
        content.querySelector<HTMLElement>("[data-cancel]")
      }
      className={WIDTH[width]}
    >
      <DialogTitle className="pr-8 font-semibold">{title}</DialogTitle>
      <div className="min-w-0 [&>:last-child]:mb-0">{children}</div>
      <DialogFooter>
        <Button data-cancel onClick={onClose}>
          {cancelLabel}
        </Button>
        {actions}
      </DialogFooter>
      <IconButton
        icon="close"
        label="창 닫기"
        className="absolute top-2 right-2"
        onClick={onClose}
      />
    </Modal>
  );
}
