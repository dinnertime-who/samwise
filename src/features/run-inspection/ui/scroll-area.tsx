import type { ReactNode } from "react";

/** 창의 긴 내용. 제목과 버튼은 늘 보이고, 초점을 두면 화살표로 굴린다. */
export function ScrollArea({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: 키보드로 굴리려면 초점을 받아야 한다
      tabIndex={0}
      className="-mx-1 max-h-[calc(100vh-200px)] overflow-y-auto px-1"
    >
      {children}
    </section>
  );
}
