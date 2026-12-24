import { type FocusEvent, useEffect, useRef, useState } from "react";
import { inOverlay } from "../../../shared/lib/overlay";
import { useMediaQuery } from "../../../shared/lib/use-media-query";

/** 창 폭이 이보다 좁으면 목록을 접는다. */
const NARROW = "(max-width: 1199px)";

const FOCUSABLE =
  '[role="treeitem"][tabindex="0"], button, input, [tabindex="0"]';

/**
 * 접힌 목록을 위로 잠깐 펼치는 동작. 펼치면 초점이 목록으로 가고,
 * Esc, 바깥 클릭, 초점이 바깥으로 나가면 닫힌다.
 */
export function useFlyout() {
  const narrow = useMediaQuery(NARROW);
  const [wanted, setWanted] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const open = narrow && wanted;

  if (!narrow && wanted) setWanted(false);

  useEffect(() => {
    if (!open) return;
    const items = list.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    const current = list.current?.querySelector<HTMLElement>(
      '[role="treeitem"][tabindex="0"]',
    );
    (current ?? items?.[0])?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      // 안쪽의 입력칸이나 메뉴, 확인 창이 쓴 Esc 는 넘긴다.
      const taken = event.defaultPrevented || inOverlay(event.target);
      if (event.key !== "Escape" || taken) return;
      setWanted(false);
      rail.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const inside =
        list.current?.contains(target) ||
        rail.current?.contains(target) ||
        inOverlay(target);
      if (!inside) setWanted(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!open || !next) return;
    const inside =
      list.current?.contains(next) ||
      rail.current?.contains(next) ||
      inOverlay(next);
    if (!inside) setWanted(false);
  };

  return {
    narrow,
    open,
    rail,
    list,
    onBlur,
    toggle: (sameSection: boolean) => setWanted(!(sameSection && open)),
  };
}
