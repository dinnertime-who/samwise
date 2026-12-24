import { createElement, type RefObject, useState } from "react";
import type { ElementPath } from "../../../shared/ui-spec";
import { type Drop, type DropZone, dropAt, zoneAt } from "../model/drop.ts";
import { acceptsChildren, movableKey } from "../model/operations.ts";
import { targetAt } from "../model/target.ts";
import { followPointer } from "./follow-pointer.ts";
import type { SpecEditor } from "./use-spec-editor.ts";

interface Found {
  destination: Drop;
  row: DOMRect;
  zone: DropZone;
}

/** 포인터 아래의 줄에서 놓을 자리를 찾는다. */
function find(
  editor: SpecEditor,
  moving: ElementPath,
  { clientX, clientY }: PointerEvent,
): Found | null {
  const item = document
    .elementFromPoint(clientX, clientY)
    ?.closest<HTMLElement>("[data-roving-key]");
  const over = item?.dataset.rovingKey;
  if (!(item && over && editor.document.spec.elements[over])) return null;
  const row = item.getBoundingClientRect();
  const element = editor.document.spec.elements[over];
  const accepts = acceptsChildren(editor);
  const zone = zoneAt((clientY - row.top) / row.height, {
    inside: accepts(element),
    edgeOnly: over === editor.document.spec.root,
  });
  const destination = dropAt(editor.document.spec, accepts, {
    moving,
    over,
    zone,
  });
  return destination ? { destination, row, zone } : null;
}

function indicatorStyle({ row, zone }: Found, list: DOMRect) {
  const box = { left: row.left - list.left, width: row.width };
  if (zone === "inside") {
    return { ...box, top: row.top - list.top, height: row.height };
  }
  const edge = zone === "before" ? row.top : row.bottom;
  return { ...box, top: edge - list.top - 1, height: 2 };
}

/** 요소 목록의 줄을 끌어 순서와 컨테이너를 바꾼다. */
export function useTreeDrag(
  editor: SpecEditor,
  list: RefObject<HTMLDivElement | null>,
) {
  const [found, setFound] = useState<Found | null>(null);

  const start = (
    down: { button: number; clientX: number; clientY: number },
    path: ElementPath,
  ) => {
    const key = movableKey(editor, targetAt(editor, path));
    if (down.button !== 0 || !key) return;
    let latest: Found | null = null;
    followPointer(down, {
      move: (event) => {
        latest = find(editor, key, event);
        setFound(latest);
      },
      end: (moved) => {
        setFound(null);
        if (moved && latest) editor.drop(key, latest.destination);
      },
    });
  };

  const box = list.current?.getBoundingClientRect();
  const indicator =
    found &&
    box &&
    createElement("div", {
      "aria-hidden": true,
      className:
        found.zone === "inside"
          ? "pointer-events-none absolute rounded-control border-2 border-design"
          : "pointer-events-none absolute bg-design",
      style: indicatorStyle(found, box),
    });

  return { start, indicator };
}
