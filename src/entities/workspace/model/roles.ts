import { isAppError, saveSpec, trashSpec } from "../../../shared/api/index.ts";
import {
  checkDeletion,
  type Id,
  type RoleDocument,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { errorLine } from "../lib/error-text.ts";
import { refKey } from "../lib/ref-key.ts";
import { rereadWorkspace, serially } from "./changes.ts";
import { contentsOf } from "./contents.ts";
import { editor } from "./editor.ts";
import { epochNow } from "./epoch.ts";
import { leaveDocument } from "./leave.ts";
import { applyChanges, applyLoaded } from "./session.ts";
import { sessionNow, updateSession, workspaceStore } from "./store.ts";

/** 권한은 화면에서 여는 문서가 아니다. 연 문서를 그대로 두고 바로 저장한다. */

export interface RoleChange {
  name?: string;
  accountName?: string;
  /** null이면 로그인 시나리오를 비운다. */
  loginScenarioId?: Id | null;
}

const CHANGED =
  "그 사이 워크스페이스의 내용이 달라져 멈췄습니다. 다시 확인해 주세요";

const roleRef = (projectId: Id, id: Id) => ({
  kind: "role" as const,
  projectId,
  id,
});

function changed(role: RoleDocument, change: RoleChange): RoleDocument {
  const { loginScenarioId = role.loginScenarioId, ...fields } = change;
  const { loginScenarioId: _, ...rest } = role;
  return {
    ...rest,
    ...fields,
    ...(loginScenarioId && { loginScenarioId }),
  };
}

async function save(
  projectId: Id,
  document: RoleDocument,
  expectedHash: string | null,
): Promise<RoleDocument> {
  const ref = roleRef(projectId, document.id);
  const at = epochNow();
  const saved = await saveSpec({
    ref,
    text: serializeDocument(document),
    expectedHash,
  });
  if (at === epochNow()) {
    updateSession((session) =>
      applyLoaded(session, { ref, ...saved, document }),
    );
  }
  return document;
}

/** 실패하면 던진다. */
export function createRoleFile(
  projectId: Id,
  role: RoleDocument,
): Promise<RoleDocument> {
  return serially(() => save(projectId, role, null));
}

/**
 * 지금 읽어 둔 내용에 바꾼 값만 얹어 저장한다. 그 사이 파일이 밖에서 바뀌었으면 덮어쓰지
 * 않고, 다시 읽은 뒤 던진다. 실패하면 던진다.
 */
export async function updateRole(
  projectId: Id,
  id: Id,
  change: RoleChange,
): Promise<RoleDocument> {
  try {
    // 앞의 저장이 끝난 뒤의 해시를 읽는다.
    return await serially(async () => {
      const loaded = sessionNow()?.documents.get(
        refKey(roleRef(projectId, id)),
      );
      if (!loaded) {
        throw { code: "fileMissing", message: "권한 파일이 없습니다" };
      }
      const document = loaded.document as RoleDocument;
      const next = changed(document, change);
      if (serializeDocument(next) === serializeDocument(document)) return next;
      return save(projectId, next, loaded.hash);
    });
  } catch (error) {
    if (isAppError(error) && error.code === "fileChanged") {
      await rereadWorkspace();
    }
    throw error;
  }
}

/** 권한 파일을 휴지통으로 옮긴다. 지우지 못했으면 이유를, 지웠으면 null을 돌려준다. */
export async function trashRole(projectId: Id, id: Id): Promise<string | null> {
  // 연 시나리오에서 고른 권한까지 디스크에 있어야 쓰는 곳을 알 수 있다. 문서는 닫지 않는다.
  if (!(await leaveDocument("document"))) {
    return "저장하지 못한 내용이 있어 지우지 않았습니다";
  }
  const before = sessionNow();
  await rereadWorkspace();
  const ref = roleRef(projectId, id);
  return serially(async () => {
    const session = sessionNow();
    // 읽지 못한 이유는 다시 읽기가 알림에 남긴다.
    if (!session || session === before || session.path !== before?.path) {
      return workspaceStore.getState().alert ?? CHANGED;
    }
    const loaded = session.documents.get(refKey(ref));
    const contents = contentsOf(session, editor.getState());
    if (!loaded || !checkDeletion(contents, ref).ok) return CHANGED;
    await trashSpec({ ref, expectedHash: loaded.hash });
    updateSession((current) => applyChanges(current, [], [ref]));
    return null;
  }).catch(errorLine);
}
