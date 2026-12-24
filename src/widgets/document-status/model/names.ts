import type { Editing } from "../../../entities/workspace";
import type { SpecRef } from "../../../shared/api";

export function fileName(ref: SpecRef): string {
  return "id" in ref ? `${ref.id}.json` : `${ref.kind}.json`;
}

/** '로그인 (abc.json)'처럼 문서 이름과 파일 이름. */
export function documentName({ ref, draft }: Editing): string {
  return `'${draft.document.name}' (${fileName(ref)})`;
}
