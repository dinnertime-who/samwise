import { createElement, type ReactElement, useEffect, useState } from "react";
import { Popover, SearchInput } from "../../../shared/ui";
import type { IconNodes } from "../../../shared/ui-spec";
import {
  type LibraryIcon,
  loadIcons,
  searchIcons,
} from "../lib/icon-library.ts";

/** 한 번에 그리는 수. 나머지는 찾아서 고른다. */
const SHOWN = 210;

export function IconGlyph({ nodes }: { nodes: IconNodes }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      {nodes.map(([tag, attributes], index) =>
        createElement(tag, { key: `${index}:${tag}`, ...attributes }),
      )}
    </svg>
  );
}

function IconGrid({
  onPick,
  onClose,
}: {
  onPick: (icon: LibraryIcon) => void;
  onClose: () => void;
}) {
  const [icons, setIcons] = useState<LibraryIcon[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let stale = false;
    void loadIcons().then((loaded) => {
      if (!stale) setIcons(loaded);
    });
    return () => {
      stale = true;
    };
  }, []);
  const found = icons ? searchIcons(icons, query) : [];
  return (
    <>
      <div className="-mx-4">
        <SearchInput
          label="아이콘 찾기"
          query={query}
          onChange={setQuery}
          onClose={onClose}
        />
      </div>
      <div className="-mr-1 grid max-h-72 grid-cols-7 gap-0.5 overflow-y-auto pr-1">
        {found.slice(0, SHOWN).map((icon) => (
          <button
            key={icon.name}
            type="button"
            title={icon.name}
            aria-label={icon.name}
            className="flex size-9 items-center justify-center rounded-md hover:bg-muted"
            onClick={() => onPick(icon)}
          >
            <IconGlyph nodes={icon.nodes} />
          </button>
        ))}
      </div>
      {icons && found.length === 0 && (
        <p className="text-muted-foreground">
          맞는 아이콘이 없습니다. 영어 이름으로 찾습니다.
        </p>
      )}
      {found.length > SHOWN && (
        <p className="text-muted-foreground text-xs">
          {found.length}개 가운데 {SHOWN}개. 이름으로 찾아 주세요.
        </p>
      )}
    </>
  );
}

/** 누르면 아이콘을 고르는 판을 여는 버튼 */
export function IconPicker({
  label,
  onPick,
  children,
}: {
  label: string;
  onPick: (icon: LibraryIcon) => void;
  children: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label={label}
      open={open}
      onOpenChange={setOpen}
      trigger={children}
    >
      <IconGrid
        onClose={() => setOpen(false)}
        onPick={(icon) => {
          setOpen(false);
          onPick(icon);
        }}
      />
    </Popover>
  );
}
