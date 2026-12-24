import { useEffect, useRef } from "react";
import { TextInput } from "./text-input";

/** 목록의 찾기 칸. 열리면 초점을 받고 Esc 로 닫는다. */
export function SearchInput({
  label,
  query,
  onChange,
  onClose,
}: {
  label: string;
  query: string;
  onChange: (query: string) => void;
  onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="px-4 pb-1.5">
      <TextInput
        ref={input}
        aria-label={label}
        placeholder="이름으로 찾기"
        value={query}
        onChange={onChange}
        onKeyDown={(event) => {
          // 조합 중의 Esc는 글자 조합만 끝낸다.
          if (event.key !== "Escape" || event.keyCode === 229) return;
          event.preventDefault();
          onClose();
        }}
      />
    </div>
  );
}
