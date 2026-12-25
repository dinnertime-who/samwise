import { type FormEvent, useEffect, useState } from "react";
import {
  createNewWorkspace,
  describeError,
  errorLine,
  useProjectFields,
} from "../../../entities/workspace";
import {
  type AppErrorCode,
  checkFolder,
  defaultWorkspaceParent,
  isAppError,
} from "../../../shared/api";
import { pickFolder } from "../../../shared/lib/pick-folder";
import { openFound } from "./open-found";

function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? "";
}

/** 오류가 `code`면 그 메시지에 든 경로. */
function pathIn(error: unknown, code: AppErrorCode): string | null {
  return isAppError(error) && error.code === code
    ? describeError(error).detail
    : null;
}

/** `folder`이거나 그 바깥인 워크스페이스. 있으면 `folder`에는 만들 수 없다. */
async function workspaceAround(folder: string): Promise<string | null> {
  const check = await checkFolder(folder);
  if (check.kind === "workspace") return check.path;
  return check.kind === "inside" ? check.workspaces[0].path : null;
}

/** 새 워크스페이스의 입력값과 만들기. `here`를 주면 그 폴더를 그대로 쓴다. */
export function useCreateWorkspace(
  given: string | undefined,
  onClose: () => void,
) {
  const [here, setHere] = useState(given);
  const [name, setName] = useState(given ? baseName(given) : "");
  const [parent, setParent] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** 만들려는 자리에 이미 있는 워크스페이스. */
  const [existing, setExisting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const project = useProjectFields();
  const location = here ?? parent;
  const complete = name.trim() !== "" && location !== null && project.complete;

  useEffect(() => {
    if (given) return;
    // 알아내지 못하면 직접 고르게 둔다. 먼저 고른 위치는 바꾸지 않는다.
    defaultWorkspaceParent()
      .then((path) => setParent((chosen) => chosen ?? path))
      .catch(() => {});
  }, [given]);

  const chooseParent = async () => {
    try {
      const chosen = await pickFolder(
        "워크스페이스 폴더를 만들 위치",
        parent ?? undefined,
      );
      if (!chosen) return;
      setError(null);
      const around = await workspaceAround(chosen);
      // 만들 수 없는 위치는 담지 않는다. 열지 않으면 다시 고른다.
      if (around) setExisting(around);
      else setParent(chosen);
    } catch (thrown) {
      setError(thrown);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setError(null);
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
    } catch (thrown) {
      const found = pathIn(thrown, "alreadyWorkspace");
      if (found) setExisting(found);
      else setError(thrown);
    }
    setBusy(false);
  };

  return {
    here,
    name,
    setName,
    location,
    chooseParent,
    project,
    failure: error === null ? null : errorLine(error),
    existing,
    keepEditing: () => setExisting(null),
    openExisting: (path: string) => {
      onClose();
      return openFound(path);
    },
    /** 만들려는 이름으로 이미 있는, 워크스페이스가 아닌 폴더. */
    takenFolder: pathIn(error, "folderExists"),
    makeInFolder: (path: string) => {
      setHere(path);
      setError(null);
    },
    missing: complete ? undefined : "이름, 위치, 프로젝트를 모두 채워 주세요",
    submit,
  };
}
