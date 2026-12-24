import { type KeyboardEvent, useRef, useState } from "react";
import { takenByComposition } from "./composing";

type Options<T> = {
  value: T;
  format: (value: T) => string;
  /** 받아들일 수 없는 글자면 undefined. 그러면 원래 값으로 돌아간다. */
  parse: (text: string) => T | undefined;
  onCommit: (value: T) => void;
};

/**
 * 입력 중인 글자를 따로 두고 Enter 나 초점이 나갈 때 한 번만 확정한다.
 * Esc 는 되돌린다. 확정이나 되돌림 한 번이 되돌리기 한 단계가 되게 하기 위해서다.
 */
export function useDraft<T>({ value, format, parse, onCommit }: Options<T>) {
  const [draft, setDraftState] = useState<string | null>(null);
  // Enter 직후의 blur 처럼 다시 그리기 전에 두 번 불려도 한 번만 확정해야 한다.
  const pending = useRef<string | null>(null);

  const setDraft = (next: string | null) => {
    pending.current = next;
    setDraftState(next);
  };

  const commit = () => {
    const text = pending.current;
    if (text === null) return;
    setDraft(null);
    const parsed = parse(text);
    if (parsed !== undefined && format(parsed) !== format(value)) {
      onCommit(parsed);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (takenByComposition(event)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape" && pending.current !== null) {
      // 고치던 글자만 되돌리고, 바깥의 창이나 메뉴는 닫지 않는다.
      event.preventDefault();
      event.stopPropagation();
      setDraft(null);
    }
  };

  return {
    text: draft ?? format(value),
    setDraft,
    inputProps: {
      value: draft ?? format(value),
      onChange: (event: { currentTarget: { value: string } }) =>
        setDraft(event.currentTarget.value),
      onBlur: commit,
      onKeyDown,
    },
  };
}
