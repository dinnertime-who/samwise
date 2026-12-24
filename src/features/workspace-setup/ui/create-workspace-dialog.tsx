import { type FormEvent, useId, useState } from "react";
import { createNewWorkspace, errorLine } from "../../../entities/workspace";
import { shortenPath } from "../../../shared/lib/display-path";
import { pickFolder } from "../../../shared/lib/pick-folder";
import { Button, Dialog, Field, TextInput, Truncate } from "../../../shared/ui";
import { ProjectFields, useProjectFields } from "./project-fields";

type Props = {
  /** 주면 이 폴더를 그대로 워크스페이스로 만든다. */
  here?: string;
  onClose: () => void;
};

function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? "";
}

function useCreateForm({ here, onClose }: Props) {
  const [name, setName] = useState(here ? baseName(here) : "");
  const [parent, setParent] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const project = useProjectFields();
  const location = here ?? parent;
  const complete = name.trim() !== "" && location !== null && project.complete;

  const chooseParent = async () => {
    const chosen = await pickFolder("워크스페이스 폴더를 만들 위치");
    if (chosen) setParent(chosen);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setFailure(null);
    const request = {
      name: name.trim(),
      projectName: project.name.trim(),
      projectFolder: project.folder,
    };
    try {
      const made = await createNewWorkspace(
        here ? { ...request, path: here } : { ...request, parent: location },
      );
      if (made) onClose();
    } catch (error) {
      setFailure(errorLine(error));
    }
    setBusy(false);
  };

  return {
    name,
    setName,
    location,
    chooseParent,
    project,
    failure,
    missing: complete ? undefined : "이름, 위치, 프로젝트를 모두 채워 주세요",
    submit,
  };
}

export function CreateWorkspaceDialog(props: Props) {
  const { here, onClose } = props;
  const form = useCreateForm(props);
  const formId = useId();

  return (
    <Dialog
      open
      width={440}
      title={here ? "여기에 워크스페이스 만들기" : "새 워크스페이스"}
      onClose={onClose}
      actions={
        <Button
          size="lg"
          variant="primary"
          type="submit"
          form={formId}
          disabledReason={form.missing}
        >
          만들기
        </Button>
      }
    >
      <form id={formId} onSubmit={form.submit}>
        <Field label="이름">
          <TextInput
            aria-label="워크스페이스 이름"
            data-autofocus
            value={form.name}
            onChange={form.setName}
          />
        </Field>
        <Field label="위치">
          <span className="min-w-0 flex-1 truncate text-sub">
            {form.location ? (
              <Truncate text={shortenPath(form.location)} keep="end" />
            ) : (
              "고르지 않음"
            )}
          </span>
          {!here && (
            <Button size="sm" onClick={form.chooseParent}>
              위치 고르기
            </Button>
          )}
        </Field>
        {!here && (
          <p className="mb-2 pl-21 text-label text-sub">
            고른 위치에 워크스페이스 이름으로 폴더를 만듭니다.
          </p>
        )}
        <ProjectFields fields={form.project} label="첫 프로젝트" />
        <button type="submit" hidden />
      </form>
      {form.failure && (
        <p role="alert" className="mt-2 text-actual">
          {form.failure}
        </p>
      )}
    </Dialog>
  );
}
