import type { ReactNode } from "react";

/** 워크스페이스와 프로젝트를 색이 아니라 글자로 구분한다. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-4.25 shrink-0 items-center rounded-tag border border-line bg-panel px-1.25 font-normal text-caption text-mini">
      {children}
    </span>
  );
}
