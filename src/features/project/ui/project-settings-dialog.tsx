import { useState } from "react";
import {
  DeletionNote,
  errorLine,
  type ProjectItem,
  removeProject,
  renameProject,
  setProjectInspectionUrl,
  useDeletionPreview,
  useWorkspace,
  waitingReason,
  workspaceContents,
} from "../../../entities/workspace";
import {
  AddressField,
  Button,
  Dialog,
  Field,
  TextField,
} from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";

type Project = ProjectItem & { id: Id };

/** 프로젝트 주소를 쓰는 시나리오와, 바꾸면 달라지는 일 */
function addressNote(using: number, own: number): string {
  const used = `시나리오 ${using}개가 이 주소를 씁니다.`;
  const apart = own > 0 ? ` ${own}개는 따로 정했습니다.` : "";
  const again =
    using > 0
      ? ` 주소를 바꾸면 ${using}개는 검수하기 전에 다시 확인받습니다.`
      : "";
  return used + apart + again;
}

export function ProjectSettingsDialog({
  project,
  focus = "name",
  onClose,
}: {
  project: Project;
  focus?: "name" | "address";
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const contents = useWorkspace(workspaceContents);
  const last = useWorkspace(
    ({ view }) => view.phase === "open" && view.session.projects.length <= 1,
  );
  /** 있으면 지금은 지울 수 없는 이유다. */
  const blocked = useWorkspace((state) => state.lock?.deleting);
  const preview = useDeletionPreview(
    confirming && !blocked ? { kind: "project", projectId: project.id } : null,
  );
  const saved = contents?.projects.find((item) => item.id === project.id);
  const scenarios = saved?.scenarios ?? [];
  const own = scenarios.filter((scenario) => scenario.inspectionUrl).length;

  const changeUrl = async (url: string | undefined) => {
    setFailure(null);
    try {
      await setProjectInspectionUrl(project.id, url);
    } catch (error) {
      setFailure(errorLine(error));
    }
  };

  const rename = async (value: string) => {
    const name = value.trim();
    if (!name) return;
    setFailure(null);
    try {
      await renameProject(project.id, name);
    } catch (error) {
      setFailure(errorLine(error));
    }
  };

  const remove = async () => {
    setFailure(null);
    try {
      if (await removeProject(project.id)) onClose();
    } catch (error) {
      setFailure(errorLine(error));
    }
    setConfirming(false);
  };

  return (
    <>
      <Dialog
        open
        width={440}
        title="프로젝트 설정"
        cancelLabel="닫기"
        onClose={onClose}
      >
        <Field label="이름">
          <TextField
            label="프로젝트 이름"
            data-autofocus={focus === "name" || undefined}
            value={project.name}
            onCommit={rename}
          />
        </Field>
        <div className="mb-1 flex">
          <span className="w-18 shrink-0 text-muted-foreground leading-7.5">
            검수 주소
          </span>
          <div className="min-w-0 flex-1">
            <AddressField
              label="검수 주소"
              data-autofocus={focus === "address" || undefined}
              value={saved?.inspectionUrl ?? ""}
              onCommit={changeUrl}
            >
              <p className="mt-1 text-xs text-muted-foreground">
                {addressNote(scenarios.length - own, own)}
              </p>
            </AddressField>
          </div>
        </div>
        <Field label="폴더">projects/{project.folder}</Field>
        <div className="mt-3">
          <Button
            variant="text"
            disabledReason={
              last ? "마지막 프로젝트는 지울 수 없습니다" : undefined
            }
            onClick={() => setConfirming(true)}
          >
            프로젝트 지우기
          </Button>
          {last && (
            <p className="text-xs text-muted-foreground">
              마지막 프로젝트는 지울 수 없습니다. 다른 프로젝트를 만든 뒤 지워
              주세요.
            </p>
          )}
        </div>
        {failure && (
          <p role="alert" className="mt-2 text-actual">
            {failure}
          </p>
        )}
      </Dialog>
      <Dialog
        open={confirming}
        title={
          blocked
            ? `'${project.name}' 프로젝트를 지울 수 없습니다`
            : `'${project.name}' 프로젝트를 지울까요?`
        }
        cancelLabel={blocked ? "닫기" : "취소"}
        onClose={() => setConfirming(false)}
        actions={
          !blocked && (
            <Button disabledReason={waitingReason(preview)} onClick={remove}>
              프로젝트 지우기
            </Button>
          )
        }
      >
        {blocked ? (
          <p>{blocked}</p>
        ) : (
          <>
            <p>
              페이지 {project.pageCount}개와 시나리오 {project.scenarioCount}
              개가 함께 지워집니다.
            </p>
            <p className="mt-1 text-muted-foreground">
              projects/{project.folder} 폴더를 휴지통으로 옮깁니다.
            </p>
            <DeletionNote preview={preview} />
          </>
        )}
      </Dialog>
    </>
  );
}
