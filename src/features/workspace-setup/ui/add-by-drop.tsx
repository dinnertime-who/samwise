import { useState } from "react";
import { modalOpen } from "../../../shared/lib/overlay";
import { type AddStep, nextStep } from "../model/add-step";
import { openFound } from "../model/open-found";
import { useFolderDrop } from "../model/use-folder-drop";
import { AddWorkspaceDialog } from "./add-workspace-dialog";
import { DropOverlay } from "./drop-overlay";

/** 화면에 폴더를 놓아 추가한다. 물을 것이 있을 때만 창을 띄운다. 창이 떠 있으면 받지 않는다. */
export function AddByDrop() {
  const [step, setStep] = useState<AddStep | null>(null);
  const over = useFolderDrop(
    () => !modalOpen(),
    async (path) => {
      const next = await nextStep(path);
      if (next.type === "open") await openFound(next.path);
      else setStep(next);
    },
  );

  return (
    <>
      {over && <DropOverlay />}
      {step && (
        <AddWorkspaceDialog start={step} onClose={() => setStep(null)} />
      )}
    </>
  );
}
