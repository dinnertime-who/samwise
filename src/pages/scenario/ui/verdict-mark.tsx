import type { VerdictSummary } from "../../../features/inspection-result";
import { Icon, type IconName } from "../../../shared/ui";

const MARK: Record<VerdictSummary["state"], { icon: IconName; tone: string }> =
  {
    passed: { icon: "check", tone: "text-muted-foreground" },
    failed: { icon: "close", tone: "font-semibold text-actual" },
    canceled: { icon: "warning", tone: "text-muted-foreground" },
  };

/** 판정. 아이콘과 글자로 알린다. */
export function VerdictMark({ verdict }: { verdict: VerdictSummary }) {
  const { icon, tone } = MARK[verdict.state];
  return (
    <span className={`flex shrink-0 items-center gap-1 ${tone}`}>
      <Icon name={icon} size={14} />
      {verdict.label}
    </span>
  );
}
