import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "#kit/empty";

/** 설명 한 줄과 다음에 할 일 버튼 하나만 둔다. */
export function EmptyState({
  description,
  action,
}: {
  description: string;
  action?: ReactNode;
}) {
  return (
    <Empty className="flex-none gap-3 px-4 py-8 in-[main]:h-full">
      <EmptyHeader>
        <EmptyDescription className="break-keep">
          {description}
        </EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
