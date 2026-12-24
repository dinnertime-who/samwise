import type { ReactNode } from "react";

/** 목록과 패널의 맨 위 줄. 높이 44 */
export function PanelHeader({
  title,
  actions,
}: {
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-4">
      <h2 className="truncate font-semibold text-base">{title}</h2>
      {actions && (
        <div className="flex gap-0.5 has-[>button[aria-label]]:-mr-1.5">
          {actions}
        </div>
      )}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2.5 font-semibold text-foreground text-xs">{children}</h3>
  );
}

/** 패널의 구역. 위쪽 1px 선으로 나눈다. */
export function PanelSection({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-border border-t px-4 pt-4 pb-3.5">
      {title && <SectionTitle>{title}</SectionTitle>}
      {children}
    </section>
  );
}

/**
 * 패널의 '이름 | 조작 요소' 한 줄. 조작 요소에는 label 을 따로 준다.
 * changed 는 원본과 다른 값이라는 표시다.
 */
export function Field({
  label,
  changed = false,
  children,
}: {
  label: string;
  changed?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mb-1 flex min-h-8 items-center">
      <span
        className={`w-18 shrink-0 ${changed ? "font-semibold text-foreground" : "text-muted-foreground"}`}
      >
        {changed && (
          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-design align-middle" />
        )}
        {label}
        {changed && <span className="sr-only"> (바꾼 값)</span>}
      </span>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  );
}
