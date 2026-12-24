import { useLayoutEffect, useState } from "react";
import type { Size } from "./scale.ts";

/**
 * 요소의 크기. 배율을 주기 전의 값이고 스크롤 막대까지 센다. 작업 영역에서 막대를 빼고 재면
 * 비율이 바뀔 때마다 막대가 생겼다 없어지기를 되풀이할 수 있다.
 */
export function useElementSize(element: HTMLElement | null): Size {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      setSize((last) =>
        last.width === width && last.height === height
          ? last
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return size;
}
