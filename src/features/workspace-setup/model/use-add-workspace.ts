import { useState } from "react";
import { errorLine } from "../../../entities/workspace";
import { pickFolder } from "../../../shared/lib/pick-folder";
import { type AddStep, nextStep } from "./add-step";
import { openFound } from "./open-found";

/** '워크스페이스 추가'의 순서. 고른 폴더가 무엇인지에 따라 열거나 만들 단계로 간다. */
export function useAddWorkspace(onClose: () => void) {
  const [step, setStep] = useState<AddStep>({ type: "choose" });

  const open = async (path: string) => {
    onClose();
    await openFound(path);
  };

  const take = async (picked: string) => {
    const next = await nextStep(picked);
    if (next.type === "open") await open(next.path);
    else setStep(next);
  };

  const browse = async () => {
    setStep({ type: "choose" });
    try {
      const picked = await pickFolder("워크스페이스로 쓸 폴더 고르기");
      if (picked) await take(picked);
    } catch (error) {
      setStep({ type: "choose", failure: errorLine(error) });
    }
  };

  const create = (here?: string) => setStep({ type: "create", here });

  return { step, browse, open, create };
}
