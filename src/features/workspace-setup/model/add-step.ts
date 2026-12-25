import { errorLine } from "../../../entities/workspace";
import { checkFolder, type NearbyWorkspaces } from "../../../shared/api";

/** '워크스페이스 추가' 창의 단계. */
export type AddStep =
  | { type: "choose"; failure?: string }
  /** `here`가 있으면 고른 폴더를 그대로 쓴다. */
  | { type: "create"; here?: string }
  | { type: "nearby"; nearby: NearbyWorkspaces };

/** 고르거나 끌어다 놓은 폴더로 다음에 할 일. 워크스페이스면 바로 연다. */
export async function nextStep(
  picked: string,
): Promise<AddStep | { type: "open"; path: string }> {
  try {
    const check = await checkFolder(picked);
    if (check.kind === "workspace") return { type: "open", path: check.path };
    if (check.kind === "plain") return { type: "create", here: check.path };
    return { type: "nearby", nearby: check };
  } catch (error) {
    return { type: "choose", failure: errorLine(error) };
  }
}
