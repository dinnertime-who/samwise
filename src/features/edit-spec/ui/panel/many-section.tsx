import { Button, PanelHeader, PanelSection } from "../../../../shared/ui";
import { commandsFor } from "../commands.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { AlignButtons } from "./align-buttons.tsx";

/** 여럿을 골랐을 때 함께 하는 일 */
export function ManySection({ editor }: { editor: SpecEditor }) {
  const commands = commandsFor(editor);
  return (
    <>
      <PanelHeader title={`${editor.selection.length}개 선택`} />
      <PanelSection title="맞추기">
        <AlignButtons editor={editor} />
      </PanelSection>
      <PanelSection title="묶기">
        <div className="grid grid-cols-2 gap-1.5">
          <Button onClick={commands.group}>프레임으로 (⌘G)</Button>
          <Button onClick={() => commands.stack()}>쌓기 (⇧A)</Button>
        </div>
      </PanelSection>
    </>
  );
}
