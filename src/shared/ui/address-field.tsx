import { type ReactNode, useId, useState } from "react";
import { readAddress } from "../lib/address-text";
import { takenByComposition } from "../lib/composing";
import { CONTROL } from "./control";

/**
 * 검수 주소의 입력칸. Enter 나 초점이 나갈 때 다듬은 주소를 알린다. 못 쓰는 주소는 알리지
 * 않고 친 글자를 남긴 채 이유를 적는다.
 */
export function AddressField({
  label,
  value,
  onCommit,
  children,
  "data-autofocus": autofocus,
}: {
  label: string;
  value: string;
  /** 비운 칸이면 undefined */
  onCommit: (url: string | undefined) => void;
  /** 칸 아래의 설명 */
  children?: ReactNode;
  /** 창을 열 때 초점을 둔다. */
  "data-autofocus"?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const commit = () => {
    if (draft === null) return;
    const read = readAddress(draft);
    if ("url" in read) {
      setDraft(null);
      setError(null);
      if ((read.url ?? "") !== value) onCommit(read.url);
    } else {
      setError(read.error);
    }
  };

  return (
    <div>
      <input
        type="text"
        data-autofocus={autofocus}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        placeholder="localhost:3000"
        spellCheck={false}
        value={draft ?? value}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (takenByComposition(event)) return;
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape" && draft !== null) {
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
            setError(null);
          }
        }}
        className={CONTROL}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-actual text-label">
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
