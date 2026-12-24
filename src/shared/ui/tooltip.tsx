import { useCallback, useState } from "react";

const GAP = 4;
const EDGE = 8;

/** 마우스나 초점이 닿은 요소 아래에 글자를 띄운다. 최상위 층이라 잘리지 않는다. */
export function useTooltip(text: string | undefined) {
  const [anchor, setAnchor] = useState<Element | null>(null);

  const place = useCallback(
    (tip: HTMLSpanElement | null) => {
      if (!tip || !anchor) return;
      tip.showPopover?.();
      const at = anchor.getBoundingClientRect();
      const left = Math.min(
        at.left,
        window.innerWidth - tip.offsetWidth - EDGE,
      );
      const below = at.bottom + GAP;
      const fits = below + tip.offsetHeight <= window.innerHeight - EDGE;
      tip.style.left = `${Math.max(EDGE, left)}px`;
      tip.style.top = `${fits ? below : at.top - tip.offsetHeight - GAP}px`;
    },
    [anchor],
  );

  return {
    show: setAnchor,
    hide: useCallback(() => setAnchor(null), []),
    tooltip: anchor && text && (
      <span
        ref={place}
        popover="manual"
        role="tooltip"
        className="pointer-events-none fixed inset-auto max-w-80 rounded-control border border-field bg-panel px-2 py-1 text-left font-normal text-ink text-label whitespace-normal break-all"
      >
        {text}
      </span>
    ),
  };
}
