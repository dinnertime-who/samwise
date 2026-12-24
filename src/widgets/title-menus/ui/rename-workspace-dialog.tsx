import { type FormEvent, useId, useState } from "react";
import { errorLine, renameWorkspace } from "../../../entities/workspace";
import { Button, Dialog, Field, TextInput } from "../../../shared/ui";

export function RenameWorkspaceDialog({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}) {
  const [value, setValue] = useState(name);
  const [failure, setFailure] = useState<string | null>(null);
  const formId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = value.trim();
    if (!next) return;
    setFailure(null);
    try {
      await renameWorkspace(next);
      onClose();
    } catch (error) {
      setFailure(errorLine(error));
    }
  };

  return (
    <Dialog
      open
      title="워크스페이스 이름 바꾸기"
      onClose={onClose}
      actions={
        <Button
          variant="primary"
          type="submit"
          form={formId}
          disabledReason={value.trim() ? undefined : "이름을 적어 주세요"}
        >
          이름 바꾸기
        </Button>
      }
    >
      <form id={formId} onSubmit={submit}>
        <Field label="이름">
          <TextInput
            aria-label="워크스페이스 이름"
            data-autofocus
            value={value}
            onChange={setValue}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          폴더 이름은 바뀌지 않습니다.
        </p>
      </form>
      {failure && (
        <p role="alert" className="mt-2 text-actual">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
