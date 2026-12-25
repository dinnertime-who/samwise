import type { ReactNode } from "react";

/** '이름 | 조작 요소' 한 줄. 조작 요소에는 label 을 따로 준다. */
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-1 flex min-h-8 items-center">
      <span className="w-18 shrink-0 text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  );
}
