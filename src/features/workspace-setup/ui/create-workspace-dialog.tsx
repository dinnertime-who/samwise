import { useId } from "react";
import { ProjectFields } from "../../../entities/workspace";
import { joinPath, shortenPath } from "../../../shared/lib/display-path";
import { Button, Dialog, Field, TextInput, Truncate } from "../../../shared/ui";
import { useCreateWorkspace } from "../model/use-create-workspace";
import { OpenExistingDialog } from "./open-existing-dialog";

type Props = {
  /** 주면 이 폴더를 그대로 워크스페이스로 만든다. */
  here?: string;
  onClose: () => void;
};

/** 만들어질 폴더의 전체 경로. 이름을 적기 전에는 규칙만 알린다. */
function NewFolderNote({
  parent,
  name,
}: {
  parent: string | null;
  name: string;
}) {
  return (
    <p className="mb-2 break-all pl-18 text-muted-foreground text-xs">
      {parent && name
        ? `${shortenPath(joinPath(parent, name))} 폴더를 만듭니다`
        : "이 위치에 워크스페이스 이름으로 폴더를 만듭니다"}
    </p>
  );
}

export function CreateWorkspaceDialog({ here: given, onClose }: Props) {
  const form = useCreateWorkspace(given, onClose);
  const { here, existing, takenFolder } = form;
  const formId = useId();

  return (
    <Dialog
      open
      width={440}
      title={here ? "이 폴더에 워크스페이스 만들기" : "새 워크스페이스 만들기"}
      onClose={onClose}
      actions={
        <Button
          variant="primary"
          type="submit"
          form={formId}
          disabledReason={form.missing}
        >
          만들기
        </Button>
      }
    >
      {here && (
        <p className="mb-3 text-muted-foreground">
          아직 워크스페이스가 아닌 폴더입니다. 만들면 workspace.samwise 파일과
          components, fonts, projects 폴더가 생깁니다.
        </p>
      )}
      <form id={formId} onSubmit={form.submit}>
        <Field label="이름">
          <TextInput
            aria-label="워크스페이스 이름"
            data-autofocus
            value={form.name}
            onChange={form.setName}
          />
        </Field>
        <Field label={here ? "폴더" : "위치"}>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {form.location ? (
              <Truncate text={shortenPath(form.location)} keep="end" />
            ) : (
              "고르지 않음"
            )}
          </span>
          {!here && (
            <Button
              size="sm"
              aria-label={form.location ? "위치 바꾸기" : undefined}
              onClick={form.chooseParent}
            >
              {form.location ? "바꾸기" : "위치 고르기"}
            </Button>
          )}
        </Field>
        {!here && (
          <NewFolderNote parent={form.location} name={form.name.trim()} />
        )}
        <ProjectFields fields={form.project} label="첫 프로젝트" />
        <button type="submit" hidden />
      </form>
      {form.failure && (
        <p role="alert" className="mt-2 break-all text-actual">
          {form.failure}
        </p>
      )}
      {takenFolder && (
        <Button
          size="sm"
          className="mt-2"
          onClick={() => form.makeInFolder(takenFolder)}
        >
          이 폴더에 만들기
        </Button>
      )}
      {existing && (
        <OpenExistingDialog
          path={existing}
          onOpen={() => form.openExisting(existing)}
          onClose={form.keepEditing}
        />
      )}
    </Dialog>
  );
}
