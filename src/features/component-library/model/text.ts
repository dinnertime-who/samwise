import type {
  Id,
  MoveBlocker,
  MoveToWorkspacePlan,
  Owner,
  WorkspaceContents,
} from "../../../shared/ui-spec";

/** 받침에 맞는 '을', '를'. 한글로 끝나지 않으면 둘 다 적는다. */
export function objectParticle(word: string): string {
  const code = (word.codePointAt(word.length - 1) ?? 0) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 === 0 ? "를" : "을";
}

export interface Names {
  project(id: Id): string;
  component(id: Id, owner?: Owner): string;
}

export function namesOf(
  contents: WorkspaceContents,
  projects: { id: Id | null; name: string }[],
): Names {
  return {
    project: (id) => projects.find((item) => item.id === id)?.name ?? id,
    component: (id, owner) =>
      contents.components.find(
        (item) =>
          item.document.id === id &&
          (owner === undefined || item.owner === owner),
      )?.document.name ?? `${id}.json`,
  };
}

export function blockerText(blocker: MoveBlocker, names: Names): string {
  switch (blocker.reason) {
    case "missing":
      return "컴포넌트 파일이 없습니다.";
    case "unreadableFiles":
      return `읽지 못한 파일이 ${blocker.files.length}개 있어 쓰는 곳을 모두 확인할 수 없습니다.`;
    case "usedByOtherProjects":
      return `다른 프로젝트가 씁니다: ${blocker.projectIds.map(names.project).join(", ")}`;
    case "containedInWorkspaceComponents":
      return `워크스페이스 컴포넌트에 들어 있습니다: ${blocker.componentIds.map((id) => names.component(id, null)).join(", ")}`;
    case "duplicateId":
      return `같은 id의 컴포넌트가 있는 프로젝트가 있습니다: ${blocker.projectIds.map(names.project).join(", ")}`;
  }
}

export function planFailureText(
  { reason, ids }: Extract<MoveToWorkspacePlan, { ok: false }>,
  names: Names,
): string {
  const listed = ids.map((id) => names.component(id)).join(", ");
  switch (reason) {
    case "missing":
      return "컴포넌트 파일이 없습니다.";
    case "duplicateId":
      return `${listed}: 워크스페이스나 다른 프로젝트에 같은 id의 컴포넌트가 있습니다. 한쪽 파일의 id를 바꿔 주세요.`;
    case "unopenable":
      return `안에 든 컴포넌트를 열 수 없습니다: ${listed}. 그 파일을 먼저 고쳐 주세요.`;
    case "cycle":
      return `컴포넌트가 서로를 담고 있습니다: ${listed}. 한쪽에서 빼 주세요.`;
  }
}
