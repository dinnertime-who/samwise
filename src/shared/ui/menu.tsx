import { type ReactNode, useRef, useState } from "react";
import { Button as KitButton } from "#kit/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#kit/dropdown-menu";
import { Icon, type IconName } from "./icon";
import { Truncate } from "./truncate";

export type MenuItem = {
  id: string;
  label: string;
  icon?: IconName;
  /** true 나 false 를 주면 고를 수 있는 항목이 된다. */
  checked?: boolean;
  /** 오른쪽의 보조 글자. 예: 경로 */
  hint?: string;
  onSelect: () => void;
};

export type MenuSection = {
  id: string;
  title?: string;
  items: MenuItem[];
};

type MenuButtonProps = {
  /** 메뉴의 이름 */
  label: string;
  /** 버튼에 보이는 내용 */
  children: ReactNode;
  sections: MenuSection[];
};

/**
 * 버튼을 누르면 여는 메뉴. 고른 일은 메뉴가 닫히고 초점이 버튼으로 돌아온 뒤에 한다. 그래야
 * 그 일이 옮긴 초점을 메뉴가 도로 가져오지 않는다.
 */
export function MenuButton({ label, children, sections }: MenuButtonProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);

  const closeThen = (action: () => void) => {
    pending.current = action;
    setOpen(false);
  };

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <KitButton
          ref={trigger}
          type="button"
          variant="ghost"
          size="sm"
          className="min-w-0 px-2"
        >
          {children}
          <Icon
            name="chevron-down"
            size={14}
            className="text-muted-foreground"
          />
        </KitButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={label}
        collisionPadding={8}
        className="w-72"
        onCloseAutoFocus={(event) => {
          const action = pending.current;
          if (!action) return;
          pending.current = null;
          event.preventDefault();
          trigger.current?.focus();
          action();
        }}
      >
        {sections.map((section, index) => (
          <DropdownMenuGroup key={section.id} aria-label={section.title}>
            {index > 0 && <DropdownMenuSeparator />}
            {section.title && (
              <DropdownMenuLabel aria-hidden="true" className="truncate">
                {section.title}
              </DropdownMenuLabel>
            )}
            {section.items.map((item) => (
              <MenuRow key={item.id} item={item} closeThen={closeThen} />
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MenuRow({
  item,
  closeThen,
}: {
  item: MenuItem;
  closeThen: (action: () => void) => void;
}) {
  const shared = {
    textValue: item.label,
    onSelect: (event: Event) => {
      event.preventDefault();
      closeThen(item.onSelect);
    },
    className: "min-h-7.5 aria-checked:font-medium",
    children: (
      <>
        {item.icon && (
          <Icon name={item.icon} className="text-muted-foreground" />
        )}
        <Truncate text={item.label} className="flex-1" />
        {item.hint && (
          <Truncate
            text={item.hint}
            keep="end"
            className="max-w-1/2 shrink-0 font-normal text-muted-foreground text-xs"
          />
        )}
      </>
    ),
  };
  return item.checked === undefined ? (
    <DropdownMenuItem {...shared} />
  ) : (
    <DropdownMenuCheckboxItem {...shared} checked={item.checked} />
  );
}
