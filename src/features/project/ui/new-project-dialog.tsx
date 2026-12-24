import { type FormEvent, useId, useState } from "react";
import { addProject, errorLine } from "../../../entities/workspace";
import { Button, Dialog } from "../../../shared/ui";
import { ProjectFields, useProjectFields } from "../../workspace-setup";

export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const fields = useProjectFields();
  const formId = useId();
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!fields.complete || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const request = { name: fields.name.trim(), folder: fields.folder };
      if (await addProject(request)) onClose();
    } catch (error) {
      setFailure(errorLine(error));
    }
    setBusy(false);
  };

  return (
    <Dialog
      open
      title="새 프로젝트"
      onClose={onClose}
      actions={
        <Button
          size="lg"
          variant="primary"
          type="submit"
          form={formId}
          disabledReason={
            fields.complete ? undefined : "이름과 폴더 이름을 채워 주세요"
          }
        >
          만들기
        </Button>
      }
    >
      <form id={formId} onSubmit={submit}>
        <ProjectFields fields={fields} label="이름" autoFocus />
        <button type="submit" hidden />
      </form>
      {failure && (
        <p role="alert" className="mt-2 text-actual">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
