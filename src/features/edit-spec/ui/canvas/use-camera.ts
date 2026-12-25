import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Point } from "../../model/box.ts";

/** 작업 영역의 왼쪽 위에서 센, 문서의 원점과 배율 */
export type View = { x: number; y: number; zoom: number };

type Size = { width: number; height: number };

const MIN = 0.05;
const MAX = 32;
const WHEEL_SPEED = 0.01;
const STEP = 1.25;
/** 맞출 때 둘레에 남기는 여백. 아래는 도구 막대의 자리다. */
const MARGIN = { side: 48, top: 48, bottom: 88 };

const clamp = (zoom: number) => Math.min(MAX, Math.max(MIN, zoom));

/** 화면의 한 점을 그대로 두고 배율을 바꾼다. */
export function zoomedAt(view: View, at: Point, zoom: number): View {
  const next = clamp(zoom);
  const ratio = next / view.zoom;
  return {
    zoom: next,
    x: at.x - (at.x - view.x) * ratio,
    y: at.y - (at.y - view.y) * ratio,
  };
}

/** 상자가 다 보이게 가운데에 둔다. `max`보다 키우지 않는다. */
export function fitted(
  box: { x: number; y: number } & Size,
  area: Size,
  max: number,
): View {
  const width = Math.max(1, area.width - MARGIN.side * 2);
  const height = Math.max(1, area.height - MARGIN.top - MARGIN.bottom);
  const zoom = clamp(
    Math.min(
      max,
      width / Math.max(1, box.width),
      height / Math.max(1, box.height),
    ),
  );
  return {
    zoom,
    x: Math.round(MARGIN.side + (width - box.width * zoom) / 2 - box.x * zoom),
    y: Math.round(MARGIN.top + (height - box.height * zoom) / 2 - box.y * zoom),
  };
}

/** WebKit이 두 손가락으로 벌릴 때 보내는 이벤트 */
type GestureEvent = Event & { scale: number; clientX: number; clientY: number };

export type Camera = {
  view: View;
  /** 이벤트를 다루는 동안의 최신 값 */
  current(): View;
  pan(by: Point): void;
  zoomTo(zoom: number): void;
  zoomIn(): void;
  zoomOut(): void;
  /** 상자가 다 보이게. 상자는 문서의 px다. */
  fit(box: { x: number; y: number } & Size, max?: number): void;
};

/** 작업 영역의 움직이기와 확대 */
export function useCamera(area: HTMLElement | null): Camera {
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const latest = useRef(view);

  const change = useCallback((next: View) => {
    latest.current = next;
    setView(next);
  }, []);

  useEffect(() => {
    if (!area) return;
    const pointOf = (event: { clientX: number; clientY: number }) => {
      const { left, top } = area.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = latest.current;
      if (event.ctrlKey || event.metaKey) {
        const zoom = now.zoom * Math.exp(-event.deltaY * WHEEL_SPEED);
        change(zoomedAt(now, pointOf(event), zoom));
        return;
      }
      // 마우스 휠에는 가로가 없어 ⇧를 누르면 가로로 움직인다.
      const sideways = event.shiftKey && event.deltaX === 0;
      const x = sideways ? event.deltaY : event.deltaX;
      const y = sideways ? 0 : event.deltaY;
      change({ ...now, x: now.x - x, y: now.y - y });
    };
    let started = 1;
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      started = latest.current.zoom;
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      const gesture = event as GestureEvent;
      const zoom = started * gesture.scale;
      change(zoomedAt(latest.current, pointOf(gesture), zoom));
    };
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    area.addEventListener("wheel", onWheel, options);
    area.addEventListener("gesturestart", onGestureStart, options);
    area.addEventListener("gesturechange", onGestureChange, options);
    return () => controller.abort();
  }, [area, change]);

  return useMemo(() => {
    const zoomTo = (zoom: number) => {
      if (!area) return;
      const middle = { x: area.clientWidth / 2, y: area.clientHeight / 2 };
      change(zoomedAt(latest.current, middle, zoom));
    };
    return {
      view,
      current: () => latest.current,
      pan: ({ x, y }) => {
        const now = latest.current;
        change({ ...now, x: now.x + x, y: now.y + y });
      },
      zoomTo,
      zoomIn: () => zoomTo(latest.current.zoom * STEP),
      zoomOut: () => zoomTo(latest.current.zoom / STEP),
      fit: (box, max = 1) => {
        if (!area) return;
        const size = { width: area.clientWidth, height: area.clientHeight };
        change(fitted(box, size, max));
      },
    };
  }, [area, view, change]);
}
