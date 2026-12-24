import { type ReactNode, useState } from "react";
import { Icon } from "../../../shared/ui";

/** 접어 두는 묶음. '위치만 다름 12' */
export function Fold({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (count === 0) return null;
  return (
    <div className="border-line border-t">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-8 w-full items-center gap-2 rounded-control text-left"
      >
        <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
        {title} {count}
      </button>
      {open && <div className="pt-1 pb-2">{children}</div>}
    </div>
  );
}
