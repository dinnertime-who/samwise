import {
  brokenFiles,
  duplicateComponents,
  refKey,
  type Session,
} from "../../../entities/workspace";
import type { WorkspaceContents } from "../../../shared/ui-spec";
import { iconOf, type ListItem } from "./list";

const DUPLICATE =
  "워크스페이스와 프로젝트의 id가 겹쳐 열지 않습니다. 파일 하나를 지우거나 id를 바꿔 주세요";

/** 워크스페이스와 지금 연 프로젝트의 컴포넌트. 열 수 없는 것도 담는다. */
export function listItems(
  session: Session,
  contents: WorkspaceContents,
): ListItem[] {
  const { projectId } = session;
  const visible = (owner: string | null) =>
    owner === null || owner === projectId;
  const duplicated = new Set(duplicateComponents(session).map(({ id }) => id));
  const opened = contents.components
    .filter(({ owner }) => visible(owner))
    .map(({ owner, document }): ListItem => {
      const ref = {
        kind: "component" as const,
        projectId: owner,
        id: document.id,
      };
      const key = refKey(ref);
      const blocked = duplicated.has(document.id) ? DUPLICATE : undefined;
      return {
        key,
        owner,
        name: document.name || "이름 없음",
        category: document.category,
        icon: iconOf(document),
        modifiedAt: session.documents.get(key)?.modifiedAt ?? 0,
        ref: blocked ? null : ref,
        ...(blocked && { blocked }),
      };
    });
  const broken = brokenFiles(session)
    .filter(({ file }) => file.kind === "component" && visible(file.projectId))
    .map(({ file, where, why }): ListItem => {
      const name = file.id ? `${file.id}.json` : where;
      return {
        key: `broken:${where}`,
        owner: file.projectId,
        name,
        category: "",
        icon: "component",
        modifiedAt: 0,
        ref: null,
        blocked: why,
      };
    });
  return [...opened, ...broken];
}
