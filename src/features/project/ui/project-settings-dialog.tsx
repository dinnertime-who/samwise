import { useState } from "react";
import {
  errorLine,
  type ProjectItem,
  removeProject,
  renameProject,
} from "../../../entities/workspace";
import { Button, Dialog, Field, TextField } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";

type Project = ProjectItem & { id: Id };

export function ProjectSettingsDialog({
  project,
  last,
  onClose,
}: {
  project: Project;
  /** 남은 프로젝트가 이것뿐이다. */
  last: boolean;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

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
            data-autofocus
            value={project.name}
            onCommit={rename}
          />
        </Field>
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
            <p className="text-label text-sub">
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
        title={`'${project.name}' 프로젝트를 지울까요?`}
        onClose={() => setConfirming(false)}
        actions={
          <Button size="lg" onClick={remove}>
            프로젝트 지우기
          </Button>
        }
      >
        <p>
          페이지 {project.pageCount}개와 시나리오 {project.scenarioCount}개가
          함께 지워집니다.
        </p>
        <p className="mt-1 text-sub">
          projects/{project.folder} 폴더를 휴지통으로 옮깁니다.
        </p>
      </Dialog>
    </>
  );
}
