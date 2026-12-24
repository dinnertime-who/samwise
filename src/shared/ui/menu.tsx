import {
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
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
  /** 오른쪽의 보조 글자. 예: 경로, '페이지 6개' */
  hint?: string;
  /** 주면 눌리지 않고 이름 아래에 이유를 적는다. */
  disabledReason?: string;
  onSelect: () => void;
  /** 항목을 끌어 옮길 때. `closeThen`은 메뉴를 닫고 초점을 돌려놓은 뒤에 부른다. */
  onPointerDown?: (
    event: PointerEvent,
    closeThen: (action: () => void) => void,
  ) => void;
};

export type MenuSection = {
  id: string;
  title?: string;
  items: MenuItem[];
};

type Look = "title" | "icon" | "primary" | "add" | "row" | "field";

type MenuButtonProps = {
  /** 메뉴의 이름 */
  label: string;
  /** 버튼에 보이는 내용 */
  children: ReactNode;
  sections: MenuSection[];
  width?: 248 | 288;
  /** 늘어나면 메뉴를 연다. */
  openRequest?: number;
  /**
   * 여는 버튼의 모양. 'icon'은 `children`에 아이콘을 주고 `label`로 읽힌다.
   * 'primary'는 주요 버튼, 'add'는 +가 붙은 버튼, 'row'는 목록 끝의 한 줄, 'field'는 고른
   * 값을 보이는 입력칸이다.
   */
  trigger?: Look;
};

type KitProps = ComponentProps<typeof KitButton>;

const TRIGGER: Record<
  Look,
  Pick<KitProps, "variant" | "size" | "className">
> = {
  title: { variant: "ghost", size: "sm", className: "min-w-0 px-2" },
  icon: {
    variant: "ghost",
    size: "icon-sm",
    className: "text-muted-foreground",
  },
  primary: { variant: "default" },
  add: { variant: "outline" },
  field: {
    variant: "outline",
    className: "w-full min-w-0 justify-between border-input font-normal",
  },
  row: {
    variant: "ghost",
    size: "sm",
    className:
      "mx-2 w-[calc(100%-16px)] justify-start gap-2 px-2 font-normal text-muted-foreground",
  },
};

/**
 * 버튼을 누르면 여는 메뉴. 고른 일은 메뉴가 닫히고 초점이 버튼으로 돌아온 뒤에 한다. 그래야
 * 그 일이 옮긴 초점을 메뉴가 도로 가져오지 않는다.
 */
export function MenuButton({
  label,
  children,
  sections,
  width = 248,
  openRequest = 0,
  trigger: look = "title",
}: MenuButtonProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);

  const handled = useRef(openRequest);
  useEffect(() => {
    if (openRequest === handled.current) return;
    handled.current = openRequest;
    setOpen(true);
  }, [openRequest]);

  const closeThen = (action: () => void) => {
    pending.current = action;
    setOpen(false);
  };

  return (
    // modal 이면 메뉴가 열린 동안 캔버스로 끌어 놓을 수 없다.
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <KitButton
          ref={trigger}
          type="button"
          aria-label={look === "icon" ? label : undefined}
          aria-description={look === "field" ? label : undefined}
          {...TRIGGER[look]}
        >
          {look === "add" && <Icon name="plus" size={14} />}
          {children}
          {(look === "title" || look === "field") && (
            <Icon
              name="chevron-down"
              size={look === "field" ? 16 : 14}
              className="text-muted-foreground"
            />
          )}
        </KitButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={label}
        collisionPadding={8}
        style={look === "field" ? undefined : { width }}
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
              <MenuRow
                key={item.id}
                item={item}
                hasIcon={section.items.some(({ icon }) => icon)}
                closeThen={closeThen}
              />
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MenuRow({
  item,
  hasIcon,
  closeThen,
}: {
  item: MenuItem;
  /** 구역에 아이콘이 있으면 없는 항목도 글자를 맞춘다. */
  hasIcon: boolean;
  closeThen: (action: () => void) => void;
}) {
  const shared = {
    textValue: item.label,
    "aria-disabled": item.disabledReason ? true : undefined,
    onSelect: (event: Event) => {
      event.preventDefault();
      if (!item.disabledReason) closeThen(item.onSelect);
    },
    onPointerDown: (event: PointerEvent) =>
      item.onPointerDown?.(event, closeThen),
    className:
      "min-h-7.5 aria-checked:font-medium aria-disabled:text-muted-foreground",
    children: (
      <>
        {hasIcon && (
          <span className="flex w-4 shrink-0 text-muted-foreground">
            {item.icon && <Icon name={item.icon} />}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <Truncate text={item.label} />
          {item.disabledReason && (
            <span className="font-normal text-muted-foreground text-xs">
              {item.disabledReason}
            </span>
          )}
        </span>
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
