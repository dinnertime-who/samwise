import { PanelSection } from "../../../shared/ui";
import {
  findComponentUsage,
  type LibraryComponent,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import type { Names } from "../model/text";

function Row({ label, count }: { label: string; count: string }) {
  return (
    <li className="flex min-h-7 items-center justify-between gap-2">
      <span className="min-w-0 break-all">{label}</span>
      <span className="shrink-0 text-muted-foreground">{count}</span>
    </li>
  );
}

export function UsageSection({
  component: { owner, document },
  contents,
  names,
}: {
  component: LibraryComponent;
  contents: WorkspaceContents;
  names: Names;
}) {
  const usage = findComponentUsage(contents, {
    projectId: owner,
    id: document.id,
  });
  // 프로젝트 컴포넌트는 그 프로젝트의 파일만 읽으면 안다.
  const unread = usage.unreadable.filter(
    (file) => owner === null || file.projectId === owner,
  ).length;
  const shared = usage.workspaceComponentIds.length;

  return (
    <PanelSection title="고치면 함께 바뀌는 곳">
      {usage.projects.length === 0 && shared === 0 ? (
        <p className="text-muted-foreground">쓰는 곳이 없습니다.</p>
      ) : (
        <ul>
          {usage.projects.map((project) => (
            <Row
              key={project.projectId}
              label={names.project(project.projectId)}
              count={`페이지 ${project.pageIds.length}개`}
            />
          ))}
          {shared > 0 && (
            <Row label="워크스페이스 컴포넌트" count={`${shared}개`} />
          )}
        </ul>
      )}
      {unread > 0 && (
        <p className="mt-1 text-muted-foreground">
          확인하지 못한 파일 {unread}개
        </p>
      )}
    </PanelSection>
  );
}
