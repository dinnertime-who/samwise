/** 이만큼 움직여야 누르기가 아니라 끌기다. */
const THRESHOLD = 4;

/**
 * 누른 뒤의 포인터를 뗄 때까지 따라간다. HTML5 끌어 놓기는 Tauri의 파일 끌어 놓기가
 * 가로채므로 쓰지 않는다. Esc는 그만둔다.
 */
export function followPointer(
  down: { clientX: number; clientY: number },
  {
    move,
    end,
  }: {
    move(event: PointerEvent): void;
    /** `moved`가 거짓이면 끌지 않았거나 그만뒀다. `cancelled`는 그만둔 것이다. */
    end(moved: boolean, cancelled: boolean): void;
  },
): void {
  const controller = new AbortController();
  const options = { signal: controller.signal, capture: true };
  let moved = false;
  const finish = (result: boolean, cancelled = false) => {
    controller.abort();
    end(result, cancelled);
  };
  window.addEventListener(
    "pointermove",
    (event) => {
      const distance = Math.hypot(
        event.clientX - down.clientX,
        event.clientY - down.clientY,
      );
      moved ||= distance >= THRESHOLD;
      if (moved) move(event);
    },
    options,
  );
  window.addEventListener("pointerup", () => finish(moved), options);
  window.addEventListener("pointercancel", () => finish(false, true), options);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      finish(false, true);
    },
    options,
  );
}
