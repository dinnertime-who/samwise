import { type RefObject, useEffect, useRef } from "react";

/** 비율이 마지막으로 바뀐 뒤 이만큼 지나면 끝난 것으로 본다. */
const SETTLE_MS = 200;

/** 비율을 바꾸는 동안 `element`에 `data-zooming`을 붙인다. 바뀔 때마다 비율을 알려 준다. */
export function useZoomingMark(element: RefObject<HTMLElement | null>) {
  const last = useRef<number>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (zoom: number) => {
    const changed = last.current !== null && last.current !== zoom;
    last.current = zoom;
    if (!changed || !element.current) return;
    element.current.dataset.zooming = "";
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      delete element.current?.dataset.zooming;
    }, SETTLE_MS);
  };
}
