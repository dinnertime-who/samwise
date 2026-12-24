import { useRovingFocus } from "../../../shared/lib/use-roving-focus";
import { Button, Icon, type IconName } from "../../../shared/ui";

export type Section = "components" | "pages";

const ITEMS: { section: Section; label: string; icon: IconName }[] = [
  { section: "components", label: "컴포넌트", icon: "component" },
  { section: "pages", label: "페이지", icon: "page" },
];

export function IconRail({
  current,
  onSelect,
}: {
  current: Section;
  onSelect: (section: Section) => void;
}) {
  const { containerProps, itemProps } = useRovingFocus({
    keys: ITEMS.map((item) => item.section),
    preferred: current,
    axis: "vertical",
  });
  return (
    <nav
      {...containerProps}
      aria-label="메뉴"
      data-tour="menu"
      className="flex w-16 shrink-0 select-none flex-col gap-1 border-border border-r bg-sidebar px-1.5 py-2"
    >
      {ITEMS.map((item) => (
        <Button
          {...itemProps(item.section)}
          key={item.section}
          variant="ghost"
          data-section={item.section}
          aria-current={item.section === current ? "page" : undefined}
          onClick={() => onSelect(item.section)}
          className="h-auto flex-col gap-0.75 px-0 pt-2 pb-1.5 font-normal text-2xs text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          <Icon name={item.icon} size={20} />
          {item.label}
        </Button>
      ))}
    </nav>
  );
}
