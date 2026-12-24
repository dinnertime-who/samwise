import { type ComponentProps, useRef, useState } from "react";
import { CONTROL } from "./control";

type LiveTextFieldProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "onBlur" | "onKeyDown" | "type" | "aria-label"
> & {
  label: string;
  value: string;
  /** 치는 대로 부른다. Esc로 되돌릴 때는 초점을 받았을 때의 값으로 부른다. */
  onType: (value: string) => void;
  /** 한 번의 고치기가 끝났을 때(Enter나 초점이 나갈 때) */
  onDone: () => void;
};

/**
 * 치는 대로 값을 알리는 패널의 입력칸. 초점이 있는 동안에는 칸의 글자를 따로 두어,
 * 바깥의 값이 다시 내려와도 한글 조합이 끊기지 않는다.
 */
export function LiveTextField({
  label,
  value,
  onType,
  onDone,
  className = "",
  ...rest
}: LiveTextFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const before = useRef(value);

  const finish = () => {
    setDraft(null);
    onDone();
  };

  return (
    <input
      {...rest}
      type="text"
      value={draft ?? value}
      aria-label={label}
      spellCheck={false}
      onFocus={() => {
        before.current = value;
      }}
      onChange={(event) => {
        setDraft(event.currentTarget.value);
        onType(event.currentTarget.value);
      }}
      onBlur={finish}
      onKeyDown={(event) => {
        // 한글을 조합하는 중의 Enter와 Esc는 조합에만 쓴다.
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Enter") {
          event.preventDefault();
          finish();
          before.current = draft ?? value;
        } else if (event.key === "Escape" && draft !== null) {
          event.preventDefault();
          event.stopPropagation();
          onType(before.current);
          finish();
        }
      }}
      className={`${CONTROL} ${className}`}
    />
  );
}
