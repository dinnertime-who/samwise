import type { ElementPath } from "../../../../../shared/ui-spec";
import { boxBetween, centerOf, overlaps } from "../../../model/box.ts";
import { documentOrder } from "../../../model/selection.ts";
import { childPaths } from "../../../model/target.ts";
import { followPointer } from "../../follow-pointer.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import { clientOf, type Down, type GestureContext } from "./context.ts";

/** 상자로 고를 수 있는 요소. `deep`이면 안에 든 요소까지 본다. */
function candidates(editor: SpecEditor, deep: boolean): ElementPath[] {
  const { expansion, document } = editor;
  if (!deep) return childPaths(expansion, expansion.spec.root);
  return documentOrder(expansion).filter(
    (path) =>
      document.spec.elements[path] && childPaths(expansion, path).length === 0,
  );
}

/** 빈 곳에서 끌어 상자에 닿는 요소를 모두 고른다. ⇧는 고른 것에 더한다. */
export function startMarquee(context: GestureContext, down: Down): void {
  const editor = context.editor();
  const kept = down.shiftKey ? editor.selection : [];
  const from = clientOf(down);
  followPointer(down, {
    move: (event) => {
      const space = context.space();
      if (!space) return;
      const box = boxBetween(from, clientOf(event));
      const touched = candidates(editor, down.metaKey).filter((path) => {
        const rect = space.handle.find(path)?.getBoundingClientRect();
        return (
          rect &&
          overlaps(box, {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          })
        );
      });
      context.show({
        marquee: {
          center: space.inArea(centerOf(box)),
          width: box.width,
          height: box.height,
          angle: 0,
        },
      });
      context.editor().selectMany([...new Set([...kept, ...touched])]);
    },
    end: () => context.show(null),
  });
}
