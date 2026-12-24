import type { Unresolved } from "../../../shared/ui-spec";

const REASONS: Record<Unresolved["reason"], string> = {
  missing: "없는 컴포넌트",
  unopenable: "열지 못한 컴포넌트",
  duplicateId: "id가 겹친 컴포넌트",
  otherProject: "다른 프로젝트의 컴포넌트",
  projectInWorkspace: "워크스페이스에 담을 수 없는 프로젝트 컴포넌트",
  cycle: "자기를 담는 컴포넌트",
  tooLarge: "요소가 너무 많아 그리지 않음",
  strayChildren: "자식을 받지 않는 컴포넌트",
};

/** 그리지 못한 자리에 적는 이유 */
export function unresolvedLabel({ reason, componentId }: Unresolved): string {
  return `${REASONS[reason]} (${componentId})`;
}
