import type { ReactNode } from "react";
import { Icon } from "./icon";

type NoticeProps = {
  tone?: "error" | "info";
  /** 실패라면 무엇이 잘못됐고 어디를 고치면 되는지 적는다. */
  message: string;
  /** '다시 시도' 같은 버튼 */
  actions?: ReactNode;
};

export function Notice({ tone = "info", message, actions }: NoticeProps) {
  const error = tone === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      className="flex min-h-10 items-center gap-2 border-line border-b bg-panel px-4 py-1.5"
    >
      <Icon
        name={error ? "close" : "check"}
        size={14}
        className={error ? "text-actual" : "text-sub"}
      />
      <p className={`min-w-0 flex-1 ${error ? "text-actual" : "text-ink"}`}>
        {message}
      </p>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}
