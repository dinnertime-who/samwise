import {
  type ComponentProps,
  type KeyboardEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type TreeRow, treeArrow } from "../lib/roving";
import { rovingItems, useRovingFocus } from "../lib/use-roving-focus";
import { Icon, type IconName } from "./icon";
import { Tag } from "./tag";
import { Truncate } from "./truncate";

/** `icon`이 있으면 자리를 아껴 아이콘만 보이고, 글은 화면 읽기 프로그램이 읽는다. */
export type TreeNote = { text: string; icon?: IconName };

export type TreeNode = {
  id: string;
  label: string;
  icon?: IconName;
  tag?: string;
  /** 있으면 경고 아이콘을 붙이고 화면 읽기 프로그램에 이 글을 읽는다. */
  warning?: string;
  /** 줄 끝에 붙이는 말 */
  notes?: TreeNote[];
  children?: TreeNode[];
};

export type TreeGroup = {
  id: string;
  /** 분류 이름 */
  title?: string;
  items: TreeNode[];
};

type TreeProps = {
  label: string;
  groups: TreeGroup[];
  /** 지금 열려 있는 항목(hit 배경) */
  openId?: string;
  /** 선택한 항목(pick 배경) */
  selectedId?: string;
  /** 여러 항목을 고르는 트리에서 고른 항목 전부 */
  selectedIds?: readonly string[];
  /** Enter 나 클릭. `extend`는 ⇧나 ⌘와 함께 누른 것이다. */
  onOpen: (id: string, extend: boolean) => void;
  /** 항목에 초점이 있을 때 먼저 본다. 참을 돌려주면 트리의 키 처리를 하지 않는다. */
  onItemKeyDown?: (event: KeyboardEvent, id: string) => boolean;
  /** 항목에 더하는 속성. 끌어 옮기기와 두 번 클릭에 쓴다. */
  itemAttributes?: (id: string) => ComponentProps<"button">;
};

type Row = TreeRow & { node: TreeNode };

function visibleRows(
  nodes: TreeNode[],
  collapsed: ReadonlySet<string>,
  depth = 0,
): Row[] {
  return nodes.flatMap((node) => {
    if (!node.children?.length) return [{ id: node.id, depth, node }];
    const expanded = !collapsed.has(node.id);
    const row = { id: node.id, depth, node, expanded };
    if (!expanded) return [row];
    return [row, ...visibleRows(node.children, collapsed, depth + 1)];
  });
}

/**
 * 트리와 목록. ↑↓ Home End 로 옮기고 ←→ 로 접고 펼치며 Enter 로 연다.
 * 자식이 없는 항목만 주면 평평한 목록이다.
 */
export function Tree({
  label,
  groups,
  openId,
  selectedId,
  selectedIds,
  onOpen,
  onItemKeyDown,
  itemAttributes,
}: TreeProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const sections = groups.map((group) => ({
    ...group,
    rows: visibleRows(group.items, collapsed),
  }));
  const rows = sections.flatMap((section) => section.rows);
  const { lost, containerProps, itemProps } = useRovingFocus({
    keys: rows.map((row) => row.id),
    labels: rows.map((row) => row.node.label),
    preferred: selectedId ?? openId,
    axis: "vertical",
  });

  const tree = useRef<HTMLDivElement>(null);
  // 초점이 있던 항목이 지워지면 Tab이 닿을 항목이 이어받는다.
  useLayoutEffect(() => {
    if (!lost || document.activeElement !== document.body) return;
    tree.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [lost]);

  const toggle = (id: string) =>
    setCollapsed((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const onKeyDown = (event: KeyboardEvent) => {
    const items = rovingItems(event.currentTarget);
    const from = items.indexOf(event.target as HTMLElement);
    const row = rows[from];
    if (row && onItemKeyDown?.(event, row.id)) {
      event.preventDefault();
      return;
    }
    const result = event.altKey ? null : treeArrow(event.key, rows, from);
    if (!result) {
      containerProps.onKeyDown(event);
      return;
    }
    event.preventDefault();
    if (result.type === "toggle") toggle(result.id);
    else items[result.index]?.focus();
  };

  return (
    <div
      ref={tree}
      role="tree"
      aria-label={label}
      aria-multiselectable={selectedIds ? true : undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onBlur={containerProps.onBlur}
      // relative 가 없으면 줄마다 있는 숨은 글자가 창의 높이를 늘린다.
      className="relative"
    >
      {sections.map((section) => (
        // biome-ignore lint/a11y/useSemanticElements: 트리의 분류는 fieldset 이 아니다
        <div key={section.id} role="group" aria-label={section.title}>
          {section.title && (
            <div
              aria-hidden="true"
              className="truncate px-4 pt-3.5 pb-1 text-xs text-muted-foreground"
            >
              {section.title}
            </div>
          )}
          {section.rows.map((row) => (
            <TreeItem
              key={row.id}
              row={row}
              open={row.id === openId}
              selected={
                row.id === selectedId || !!selectedIds?.includes(row.id)
              }
              roving={itemProps(row.id)}
              attributes={itemAttributes?.(row.id)}
              onOpen={onOpen}
              onToggle={toggle}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

const ROW = "mx-2 flex h-7 items-center gap-2 rounded-md pr-2 text-left";

function TreeItem({
  row,
  open,
  selected,
  roving,
  attributes,
  onOpen,
  onToggle,
}: {
  row: Row;
  open: boolean;
  selected: boolean;
  roving: object;
  attributes?: ComponentProps<"button">;
  onOpen: TreeProps["onOpen"];
  onToggle: (id: string) => void;
}) {
  const { node, depth, expanded } = row;
  let tone = "hover:bg-muted [&_svg]:text-muted-foreground";
  if (open) tone = "bg-accent font-medium [&_svg]:text-muted-foreground";
  if (selected) tone = "bg-pick font-medium text-pick-ink";
  return (
    <button
      {...attributes}
      {...roving}
      type="button"
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={expanded}
      aria-selected={open || selected}
      onClick={(event) => {
        const onToggleZone = (event.target as Element).closest("[data-toggle]");
        if (onToggleZone) onToggle(node.id);
        else onOpen(node.id, event.shiftKey || event.metaKey);
      }}
      className={`${ROW} w-[calc(100%-16px)] ${tone}`}
      style={{ paddingLeft: 8 + depth * 18 }}
    >
      {expanded === undefined ? (
        node.icon && <Icon name={node.icon} />
      ) : (
        // 펼친 줄은 종류 아이콘을, 접힌 줄은 화살표를 보여준다. 누르면 접고 편다.
        <span data-toggle className="group flex shrink-0">
          <Icon
            name={expanded ? (node.icon ?? "chevron-down") : "chevron-right"}
            className={expanded ? "group-hover:hidden" : ""}
          />
          {expanded && (
            <Icon name="chevron-down" className="hidden group-hover:block" />
          )}
        </span>
      )}
      <Truncate text={node.label} className="flex-1" />
      {node.warning && (
        <>
          <Icon name="warning" size={14} />
          <span className="sr-only">{node.warning}</span>
        </>
      )}
      {node.notes?.map(({ text, icon }) =>
        icon ? (
          <span key={text} title={text} className="flex shrink-0">
            <Icon name={icon} size={14} />
            <span className="sr-only">{text}</span>
          </span>
        ) : (
          <Tag key={text}>{text}</Tag>
        ),
      )}
      {node.tag && (
        <span className="shrink-0 font-normal text-2xs text-muted-foreground">
          {node.tag}
        </span>
      )}
      {node.tag && <span className="sr-only"> 소속</span>}
    </button>
  );
}

/** 목록 끝의 '요소 추가' 같은 줄 */
export function ListButton({
  icon,
  children,
  ...rest
}: ComponentProps<"button"> & { icon: IconName }) {
  return (
    <button
      type="button"
      {...rest}
      className={`${ROW} w-[calc(100%-16px)] pl-2 text-muted-foreground hover:bg-muted hover:text-foreground`}
    >
      <Icon name={icon} />
      {children}
    </button>
  );
}
