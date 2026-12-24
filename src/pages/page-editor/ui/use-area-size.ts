import { useEffect, useState } from "react";

/**
 * `element`를 담은 작업 영역의 크기. 스크롤 막대까지 센다. 빼고 재면 비율이 바뀔 때마다
 * 막대가 생겼다 없어지기를 되풀이할 수 있다.
 */
export function useAreaSize(element: HTMLElement | null) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const main = element?.closest("main");
    if (!main) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: main.offsetWidth, height: main.offsetHeight }),
    );
    observer.observe(main);
    return () => observer.disconnect();
  }, [element]);
  return size;
}
