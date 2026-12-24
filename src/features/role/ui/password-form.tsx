import { type FormEvent, useRef, useState } from "react";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import { Button, PasswordInput } from "../../../shared/ui";

/** 친 비밀번호는 입력칸에만 있고, 등록이 끝나거나 입력칸이 사라지면 지운다. */
export function PasswordForm({
  origin,
  action,
  onSubmit,
  onCancel,
}: {
  /** 이 비밀번호를 입력할 출처 */
  origin: string;
  /** 등록 버튼의 이름 */
  action: "등록" | "바꾸기";
  /** 참이면 등록을 마쳤다. */
  onSubmit: (password: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [typed, setTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const field = input.current;
    if (!field?.value || busy) return;
    setBusy(true);
    if (await onSubmit(field.value)) {
      field.value = "";
      setTyped(false);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="mt-2">
      <p className="mb-1 break-all text-label">
        이 비밀번호는 {shortAddress(origin)}에만 입력합니다.
      </p>
      <div className="flex gap-2">
        <PasswordInput
          ref={(node) => {
            input.current = node;
            return () => {
              if (node) node.value = "";
            };
          }}
          aria-label="비밀번호"
          onInput={(event) => setTyped(event.currentTarget.value !== "")}
          className="flex-1"
        />
        <Button
          type="submit"
          disabledReason={typed && !busy ? undefined : "비밀번호를 적어 주세요"}
        >
          {action}
        </Button>
        {onCancel && <Button onClick={onCancel}>그만두기</Button>}
      </div>
    </form>
  );
}
