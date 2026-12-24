import type { ReactNode } from "react";
import { Alert } from "#kit/alert";
import { Icon } from "./icon";

type NoticeProps = {
  tone?: "error" | "info";
  /** 실패라면 무엇이 잘못됐고 어디를 고치면 되는지 적는다. */
  message: string;
  /** '다시 시도' 같은 버튼 */
  actions?: ReactNode;
};

/** 작업 영역 위의 알림 줄 */
export function Notice({ tone = "info", message, actions }: NoticeProps) {
  const error = tone === "error";
  return (
    <Alert
      role={error ? "alert" : "status"}
      variant={error ? "destructive" : "default"}
      className="flex min-h-11 items-center gap-2 rounded-none border-x-0 border-t-0 px-4 py-1.5"
    >
      <Icon name={error ? "warning" : "check"} className="translate-y-0!" />
      <p className="min-w-0 flex-1">{message}</p>
      {actions && (
        <div className="flex shrink-0 gap-2 text-foreground">{actions}</div>
      )}
    </Alert>
  );
}
