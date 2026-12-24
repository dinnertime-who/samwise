import { useState } from "react";
import { Field, TextInput } from "../../../shared/ui";

/** 프로젝트 이름으로 폴더 이름을 채운다. 폴더 이름에 쓸 수 없는 글자는 뺀다. */
function toFolderName(name: string): string {
  return name.trim().replace(/[/\\]/g, "-").replace(/^\.+/, "");
}

export function useProjectFields() {
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<string | null>(null);
  const folder = typed ?? toFolderName(name);
  return {
    name,
    folder,
    complete: name.trim() !== "" && folder !== "",
    setName,
    setFolder: setTyped,
  };
}

export function ProjectFields({
  fields,
  label,
  autoFocus = false,
}: {
  fields: ReturnType<typeof useProjectFields>;
  /** '첫 프로젝트 이름'처럼 앞에 붙는 말 */
  label: string;
  autoFocus?: boolean;
}) {
  return (
    <>
      <Field label={label}>
        <TextInput
          aria-label={label}
          data-autofocus={autoFocus || undefined}
          value={fields.name}
          onChange={fields.setName}
        />
      </Field>
      <Field label="폴더 이름">
        <TextInput
          aria-label="폴더 이름"
          value={fields.folder}
          onChange={fields.setFolder}
        />
      </Field>
    </>
  );
}
