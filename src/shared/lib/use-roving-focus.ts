import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useState,
} from "react";
import { type Axis, findByFirstChar, moveIndex } from "./roving";

const ITEM = "data-roving-key";

export function rovingItems(container: Element): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(`[${ITEM}]`)];
}

export function rovingKeyOf(element: Element): string | null {
  return element.getAttribute(ITEM);
}

type Options = {
  /** 화면에 보이는 순서의 항목 키 */
  keys: readonly string[];
  /** 초점이 밖에 있을 때 Tab 이 닿을 항목 */
  preferred?: string;
  axis: Axis;
  /** 주면 첫 글자로도 옮긴다. keys 와 순서가 같다. */
  labels?: readonly string[];
  onMove?: (key: string) => void;
};

/**
 * 여러 항목 중 하나만 Tab 순서에 두고 화살표로 옮긴다(roving tabindex).
 * containerProps 는 항목을 모두 감싸는 요소에, itemProps 는 각 항목에 편다.
 */
export function useRovingFocus({
  keys,
  preferred,
  axis,
  labels,
  onMove,
}: Options) {
  const [focused, setFocused] = useState<string | null>(null);
  const active =
    [focused, preferred].find((key) => key != null && keys.includes(key)) ??
    keys[0];

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const items = rovingItems(event.currentTarget);
      const from = items.indexOf(event.target as HTMLElement);
      if (from < 0) return;
      const next =
        moveIndex(event.key, { from, count: items.length, axis }) ??
        (labels ? findByFirstChar(labels, from, event.key) : null);
      const item = next === null ? undefined : items[next];
      if (!item) return;
      event.preventDefault();
      item.focus();
      const key = rovingKeyOf(item);
      if (key !== null) onMove?.(key);
    },
    [axis, labels, onMove],
  );

  const onBlur = useCallback((event: FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
  }, []);

  return {
    /** 초점이 있던 항목이 없어졌다. */
    lost: focused !== null && !keys.includes(focused),
    containerProps: { onKeyDown, onBlur },
    itemProps: (key: string) => ({
      [ITEM]: key,
      tabIndex: key === active ? 0 : -1,
      onFocus: () => setFocused(key),
      // macOS 의 WebKit 은 버튼을 눌러도 초점을 주지 않는다. 누른 뒤에도
      // 화살표가 이어지려면 직접 준다.
      onMouseUp: (event: MouseEvent<HTMLElement>) =>
        event.currentTarget.focus(),
    }),
  };
}
