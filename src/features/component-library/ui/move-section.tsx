import { useState } from "react";
import { moveComponents } from "../../../entities/workspace";
import { objectParticle } from "../../../shared/lib/names.ts";
import { Button, Dialog, Icon, SectionTitle } from "../../../shared/ui";
import {
  checkMoveToProject,
  type Id,
  type LibraryComponent,
  planMoveToWorkspace,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { iconOf } from "../model/list";
import { blockerText, type Names, planFailureText } from "../model/text";

type Props = {
  component: LibraryComponent;
  contents: WorkspaceContents;
  names: Names;
};

function ToWorkspaceDialog({
  component,
  contents,
  names,
  projectId,
  onClose,
}: Props & { projectId: Id; onClose: () => void }) {
  const { id, name } = component.document;
  const plan = planMoveToWorkspace(contents, { projectId, id });
  const title = `'${name}'${objectParticle(name)}`;

  if (!plan.ok) {
    return (
      <Dialog
        open
        width={440}
        title={`${title} 옮길 수 없습니다`}
        cancelLabel="닫기"
        onClose={onClose}
      >
        <p>{planFailureText(plan, names)}</p>
      </Dialog>
    );
  }

  const inner = plan.ids
    .filter((other) => other !== id)
    .flatMap((other) =>
      contents.components.filter(
        (item) => item.owner === projectId && item.document.id === other,
      ),
    );
  return (
    <Dialog
      open
      title={`${title} 워크스페이스로 옮길까요?`}
      onClose={onClose}
      actions={
        <Button
          variant="primary"
          onClick={() => {
            onClose();
            moveComponents({ ids: plan.ids, to: null });
          }}
        >
          {inner.length
            ? `컴포넌트 ${plan.ids.length}개 옮기기`
            : "워크스페이스로 옮기기"}
        </Button>
      }
    >
      <p className="text-muted-foreground">
        모든 프로젝트의 목록에 나오고, 고치면 쓰는 곳이 모두 바뀝니다. 지금 쓰는
        페이지는 그대로입니다.
      </p>
      {inner.length > 0 && (
        <div className="mt-3.5">
          <SectionTitle>안에 든 컴포넌트도 함께 옮깁니다</SectionTitle>
          <ul className="max-h-60 overflow-y-auto">
            {inner.map(({ document }) => (
              <li key={document.id} className="flex h-7 items-center gap-2">
                <Icon
                  name={iconOf(document)}
                  className="text-muted-foreground"
                />
                {document.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function ToProject({
  component,
  contents,
  names,
  projectId,
}: Props & { projectId: Id }) {
  const [confirming, setConfirming] = useState(false);
  const { id, name } = component.document;
  const check = checkMoveToProject(contents, id, projectId);

  if (!check.ok) {
    return (
      <div className="text-xs text-muted-foreground">
        <p>이 프로젝트로 옮길 수 없습니다.</p>
        {check.blockers.map((blocker) => (
          <p key={blocker.reason} className="break-all">
            {blockerText(blocker, names)}
          </p>
        ))}
      </div>
    );
  }
  return (
    <>
      <Button variant="text" onClick={() => setConfirming(true)}>
        이 프로젝트로 옮기기
      </Button>
      <Dialog
        open={confirming}
        title={`'${name}'${objectParticle(name)} 이 프로젝트로 옮길까요?`}
        onClose={() => setConfirming(false)}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setConfirming(false);
              moveComponents({ ids: [id], to: projectId });
            }}
          >
            이 프로젝트로 옮기기
          </Button>
        }
      >
        <p className="text-muted-foreground">
          '{names.project(projectId)}'에서만 쓸 수 있고 다른 프로젝트의
          목록에서는 빠집니다. 지금 쓰는 페이지는 그대로입니다.
        </p>
      </Dialog>
    </>
  );
}

/** 소속을 바꾸는 버튼, 또는 바꿀 수 없는 이유. */
export function MoveSection({
  projectId,
  ...props
}: Props & { projectId: Id }) {
  const [moving, setMoving] = useState(false);
  if (props.component.owner === null) {
    return <ToProject {...props} projectId={projectId} />;
  }
  return (
    <>
      <Button variant="text" onClick={() => setMoving(true)}>
        워크스페이스로 옮기기
      </Button>
      {moving && (
        <ToWorkspaceDialog
          {...props}
          projectId={projectId}
          onClose={() => setMoving(false)}
        />
      )}
    </>
  );
}
