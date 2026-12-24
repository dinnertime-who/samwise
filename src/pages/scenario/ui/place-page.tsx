import type { PointerEvent } from "react";
import { compareNames } from "../../../shared/lib/names.ts";
import { MenuButton } from "../../../shared/ui";
import type { Id, PageDocument, Position } from "../../../shared/ui-spec";

/** 이보다 많이 움직여야 끌기다. */
const DRAG = 4;

/** 누른 채 옮겨 놓으면 `drop`에 놓은 화면 좌표를 알린다. */
function drag(start: PointerEvent, drop: (x: number, y: number) => void) {
  const { clientX, clientY } = start;
  const up = (event: globalThis.PointerEvent) => {
    window.removeEventListener("pointerup", up);
    const moved = Math.hypot(event.clientX - clientX, event.clientY - clientY);
    if (moved <= DRAG) return;
    drop(event.clientX, event.clientY);
  };
  window.addEventListener("pointerup", up);
}

/** 페이지를 골라 단계를 놓는 버튼. 항목을 캔버스로 끌어다 놓을 수도 있다. */
export function PlacePage({
  pages,
  primary = false,
  label,
  onPlace,
  positionAt,
}: {
  pages: readonly PageDocument[];
  primary?: boolean;
  label: string;
  /** `at`이 없으면 빈자리에 놓는다. */
  onPlace: (pageId: Id, at?: Position) => void;
  positionAt?: (x: number, y: number) => Position | null;
}) {
  const items = [...pages]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((page) => ({
      id: page.id,
      label: page.name || "이름 없음",
      icon: "page" as const,
      onSelect: () => onPlace(page.id),
      onPointerDown: positionAt
        ? (event: PointerEvent, closeThen: (action: () => void) => void) =>
            drag(event, (x, y) =>
              closeThen(() => {
                const at = positionAt(x, y);
                if (at) onPlace(page.id, at);
              }),
            )
        : undefined,
    }));
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground">페이지를 먼저 만들어 주세요.</p>
    );
  }
  return (
    <MenuButton
      label={label}
      trigger={primary ? "primary" : "add"}
      sections={[
        {
          id: "pages",
          title: positionAt ? "누르거나 캔버스로 끌어 놓기" : undefined,
          items,
        },
      ]}
    >
      {label}
    </MenuButton>
  );
}
