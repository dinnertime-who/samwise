import type { ReactNode } from "react";

/** 설명 한 줄과 다음에 할 일 버튼 하나만 둔다. */
export function EmptyState({
  description,
  action,
}: {
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-8 text-center">
      <p className="text-caption">{description}</p>
      {action}
    </div>
  );
}
