import type { ReactNode } from "react";
import { Icon, type IconName } from "../../../shared/ui";

/** 창에서 고르는 한 줄. 누르면 다음 단계로 간다. */
export function ChoiceRow({
  icon,
  title,
  description,
  autoFocus = false,
  onClick,
}: {
  icon: IconName;
  title: ReactNode;
  description: ReactNode;
  autoFocus?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-autofocus={autoFocus || undefined}
      onClick={onClick}
      className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-left hover:bg-muted focus-visible:-outline-offset-2"
    >
      <Icon name={icon} className="text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{title}</span>
        <span className="text-muted-foreground text-xs">{description}</span>
      </span>
      <Icon name="chevron-right" className="text-muted-foreground" />
    </button>
  );
}
