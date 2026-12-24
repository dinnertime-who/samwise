import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { rovingItems, useRovingFocus } from "../lib/use-roving-focus";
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
  /** 항목을 끌어 옮길 때 */
  onPointerDown?: (event: PointerEvent) => void;
};

export type MenuSection = {
  id: string;
  title?: string;
  items: MenuItem[];
};

type MenuButtonProps = {
  /** 메뉴의 이름 */
  label: string;
  /** 버튼에 보이는 내용. 뒤에 아래 화살표가 붙는다. */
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
  trigger?: "title" | "icon" | "primary" | "add" | "row" | "field";
};

const TRIGGER = {
  title:
    "flex h-6.5 min-w-0 items-center gap-0.75 rounded-control px-1.5 text-ink hover:bg-hit aria-expanded:bg-hit",
  icon: "grid size-7 shrink-0 place-items-center rounded-control text-sub hover:bg-chrome hover:text-ink aria-expanded:bg-chrome",
  primary:
    "inline-flex h-7.5 shrink-0 items-center rounded-control bg-design px-3 font-semibold text-panel hover:bg-pick-ink",
  add: "inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-control border border-field bg-panel px-3 text-ink hover:bg-chrome aria-expanded:bg-chrome",
  field:
    "flex h-7.5 w-full min-w-0 items-center justify-between gap-1 rounded-control border border-field bg-panel pr-1.25 pl-2.25 text-left text-ink hover:bg-chrome",
  row: "mx-2 flex h-7 w-[calc(100%-16px)] items-center gap-2 rounded-control pr-2 pl-2 text-left text-sub hover:bg-chrome aria-expanded:bg-chrome",
};

const GAP = 4;
const EDGE = 8;
/** 아래에 이만큼 남으면 위가 더 넓어도 아래로 연다. */
const ENOUGH = 320;

/**
 * 창 제목줄에서 여는 모양의 메뉴. 화살표, Home, End, 첫 글자로 옮기고
 * Esc 나 바깥 클릭으로 닫힌다.
 */
export function MenuButton({
  label,
  children,
  sections,
  width = 248,
  openRequest = 0,
  trigger: look = "title",
}: MenuButtonProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const items = sections.flatMap((section) => section.items);
  const checked = items.find((item) => item.checked)?.id;
  const hasMark = items.some((item) => item.icon || item.checked !== undefined);
  const { containerProps, itemProps } = useRovingFocus({
    keys: items.map((item) => item.id),
    labels: items.map((item) => item.label),
    preferred: checked,
    axis: "vertical",
  });

  const handled = useRef(openRequest);

  useEffect(() => {
    if (openRequest === handled.current) return;
    handled.current = openRequest;
    popup.current?.showPopover();
  }, [openRequest]);

  const close = () => {
    popup.current?.hidePopover();
    trigger.current?.focus();
  };

  const place = () => {
    const at = trigger.current?.getBoundingClientRect();
    const element = popup.current;
    if (!at || !element) return;
    const left = Math.min(at.left, window.innerWidth - width - EDGE);
    element.style.left = `${Math.max(EDGE, left)}px`;
    // 아래가 좁고 위가 더 넓으면 버튼 위로 연다.
    const below = window.innerHeight - at.bottom - GAP - EDGE;
    const above = at.top - GAP - EDGE;
    const upward = below < ENOUGH && above > below;
    element.style.top = upward ? "auto" : `${at.bottom + GAP}px`;
    element.style.bottom = upward
      ? `${window.innerHeight - at.top + GAP}px`
      : "auto";
    element.style.maxHeight = `${upward ? above : below}px`;
  };

  const focusInitial = () => {
    const element = popup.current;
    if (!element) return;
    const all = rovingItems(element);
    const at = items.findIndex((item) => item.id === checked);
    all[Math.max(0, at)]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      // 초점을 버튼으로 돌린 뒤 브라우저가 거기서부터 다음으로 옮긴다.
      close();
    } else {
      containerProps.onKeyDown(event);
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={look === "icon" ? label : undefined}
        aria-description={look === "field" ? label : undefined}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            popup.current?.showPopover();
          }
        }}
        className={TRIGGER[look]}
      >
        {look === "add" && <Icon name="plus" size={14} />}
        {children}
        {(look === "title" || look === "field") && (
          <Icon
            name="chevron-down"
            size={14}
            className="shrink-0 text-caption"
          />
        )}
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        tabIndex={-1}
        data-tauri-drag-region="false"
        onBeforeToggle={(event) => event.newState === "open" && place()}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setOpen(opened);
          if (opened) focusInitial();
        }}
        onKeyDown={onKeyDown}
        onBlur={containerProps.onBlur}
        style={{ width }}
        className="fixed inset-auto overflow-y-auto rounded-box border border-field bg-panel py-1.5 text-ink"
      >
        {sections.map((section, index) => (
          // biome-ignore lint/a11y/useSemanticElements: 메뉴 안의 구역은 fieldset 이 아니다
          <div
            key={section.id}
            role="group"
            aria-label={section.title}
            className={index ? "mt-1.5 border-line border-t pt-1.5" : ""}
          >
            {section.title && (
              <div
                aria-hidden="true"
                className="truncate px-3 py-1 text-label text-sub"
              >
                {section.title}
              </div>
            )}
            {section.items.map((item) => (
              <MenuRow
                key={item.id}
                item={item}
                hasMark={hasMark}
                roving={itemProps(item.id)}
                onSelect={() => {
                  close();
                  item.onSelect();
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function MenuRow({
  item,
  hasMark,
  roving,
  onSelect,
}: {
  item: MenuItem;
  hasMark: boolean;
  roving: object;
  onSelect: () => void;
}) {
  const checkable = item.checked !== undefined;
  const mark = item.checked ? "check" : item.icon;
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-checked 는 menuitemcheckbox 일 때만 준다
    <button
      {...roving}
      type="button"
      role={checkable ? "menuitemcheckbox" : "menuitem"}
      aria-checked={checkable ? item.checked : undefined}
      aria-disabled={item.disabledReason ? true : undefined}
      onClick={() => !item.disabledReason && onSelect()}
      onPointerDown={item.onPointerDown}
      className="flex min-h-7.5 w-full items-center gap-2 px-3 text-left hover:bg-hit focus-visible:-outline-offset-2 aria-checked:font-semibold aria-disabled:text-sub aria-disabled:hover:bg-transparent"
    >
      {hasMark && (
        <span className="flex w-3.5 shrink-0">
          {mark && <Icon name={mark} size={14} />}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <Truncate text={item.label} />
        {item.disabledReason && (
          <span className="font-normal text-label text-sub">
            {item.disabledReason}
          </span>
        )}
      </span>
      {item.hint && (
        <Truncate
          text={item.hint}
          keep="end"
          className="max-w-1/2 shrink-0 font-normal text-caption text-label"
        />
      )}
    </button>
  );
}
