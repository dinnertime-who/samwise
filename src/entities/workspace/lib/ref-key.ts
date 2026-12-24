import type { SpecRef } from "../../../shared/api/index.ts";

export type RefKey = string;

/** 종류와 소속까지 넣는다. 워크스페이스와 프로젝트의 컴포넌트는 id가 같을 수 있다. */
export function refKey(ref: SpecRef): RefKey {
  const projectId = "projectId" in ref ? ref.projectId : null;
  const id = "id" in ref ? ref.id : null;
  return `${ref.kind}/${projectId ?? ""}/${id ?? ""}`;
}
