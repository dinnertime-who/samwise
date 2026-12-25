import {
  Checkbox,
  Field,
  NumberField,
  PanelSection,
} from "../../../../shared/ui";
import { isPositioned } from "../../model/arrange.ts";
import { isFree, movableKey } from "../../model/operations.ts";
import { patchElement } from "../../model/patch.ts";
import { parentPath } from "../../model/target.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { AlignButtons } from "./align-buttons.tsx";

/** 부모 안의 자리와 각도. 맨 바깥 요소에는 없다. */
export function PositionSection({ editor }: { editor: SpecEditor }) {
  const { target, document, expansion } = editor;
  const key = movableKey(editor, target);
  const element = key ? document.spec.elements[key] : undefined;
  if (!(key && element)) return null;
  const { props } = element;
  const parent = parentPath(expansion, key);
  const stacked = parent !== null && !isFree(editor, parent);
  const positioned = isPositioned(document.spec, key);
  const set = (values: Record<string, unknown>) =>
    editor.commit(patchElement(document, key, values));

  /** 차례에서 빼도 지금 보이는 자리에 둔다. */
  const setAbsolute = (absolute: boolean) => {
    const box = editor.boxes.current(key);
    set({
      absolute,
      x: absolute && box ? Math.round(box.x) : 0,
      y: absolute && box ? Math.round(box.y) : 0,
    });
  };

  return (
    <PanelSection title="자리">
      {positioned && (
        <>
          <AlignButtons editor={editor} />
          <Field label="X, Y">
            <div className="grid w-full grid-cols-2 gap-1.5">
              <NumberField
                label="X"
                value={props.x}
                onCommit={(x) => set({ x })}
              />
              <NumberField
                label="Y"
                value={props.y}
                onCommit={(y) => set({ y })}
              />
            </div>
          </Field>
        </>
      )}
      {"rotation" in props && element.type !== "Line" && (
        <Field label="각도">
          <NumberField
            label="각도"
            value={props.rotation}
            onCommit={(rotation) => set({ rotation })}
          />
        </Field>
      )}
      {stacked && (
        <Checkbox
          label="차례에서 빼고 자유롭게 놓기"
          checked={props.absolute}
          onChange={setAbsolute}
        />
      )}
    </PanelSection>
  );
}
