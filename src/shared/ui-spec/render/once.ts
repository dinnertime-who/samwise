import type { SyntheticEvent } from "react";

/**
 * `SpecFrame`을 감싼 요소의 이벤트 함수를 한 번만 부르게 한다. React는 그림자 영역 안에서 난
 * 이벤트를 그림자 영역과 문서의 뿌리에서 한 번씩 받아, 바깥 요소에 두 번 전한다.
 */
export function once<E extends SyntheticEvent>(
  handle: (event: E) => void,
): (event: E) => void {
  return (event) => {
    if (event.nativeEvent.currentTarget instanceof ShadowRoot) return;
    handle(event);
  };
}
