import { IconButton, type IconName, Tooltip } from "../../../../shared/ui";
import type { Alignment } from "../../model/arrange.ts";
import { commandsFor } from "../commands.ts";
import type { SpecEditor } from "../use-spec-editor.ts";

const BUTTONS: { value: Alignment; label: string; icon: IconName }[] = [
  { value: "left", label: "왼쪽 맞춤 (⌥A)", icon: "align-left" },
  { value: "center", label: "가로 가운데 (⌥H)", icon: "align-center" },
  { value: "right", label: "오른쪽 맞춤 (⌥D)", icon: "align-right" },
  { value: "top", label: "위쪽 맞춤 (⌥W)", icon: "align-top" },
  { value: "middle", label: "세로 가운데 (⌥V)", icon: "align-middle" },
  { value: "bottom", label: "아래쪽 맞춤 (⌥S)", icon: "align-bottom" },
];

/** 하나면 부모에, 여럿이면 서로에 맞추는 버튼 */
export function AlignButtons({ editor }: { editor: SpecEditor }) {
  return (
    <div className="-mx-1 mb-1 flex justify-between">
      {BUTTONS.map(({ value, label, icon }) => (
        <Tooltip key={value} text={label}>
          <IconButton
            icon={icon}
            label={label}
            onClick={() => commandsFor(editor).align(value)}
          />
        </Tooltip>
      ))}
    </div>
  );
}
