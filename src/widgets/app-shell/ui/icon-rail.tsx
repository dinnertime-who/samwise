import { Button, Icon } from "../../../shared/ui";

/** 왼쪽의 아이콘 메뉴. 페이지가 하나뿐이라 늘 그 페이지다. */
export function IconRail() {
  return (
    <nav
      aria-label="메뉴"
      className="flex w-16 shrink-0 select-none flex-col gap-1 border-border border-r bg-sidebar px-1.5 py-2"
    >
      <Button
        variant="ghost"
        aria-current="page"
        className="h-auto flex-col gap-0.75 px-0 pt-2 pb-1.5 font-normal text-2xs text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
      >
        <Icon name="component" size={20} />
        컴포넌트
      </Button>
    </nav>
  );
}
