import { useId, useState } from "react";
import {
  createRoleFile,
  DeleteDocumentDialog,
  errorLine,
  type RoleChange,
  trashRole,
  updateRole,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { compareNames } from "../../../shared/lib/names.ts";
import {
  Button,
  Dialog,
  Field,
  Icon,
  Select,
  TextField,
  TextInput,
} from "../../../shared/ui";
import {
  createRole,
  type Id,
  type ProjectContents,
  type RoleDocument,
} from "../../../shared/ui-spec";
import { PasswordSection } from "./password-section.tsx";

const NO_LOGIN = "none";

function loginOptions(project: ProjectContents, current: Id | undefined) {
  const scenarios = [...project.scenarios]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((item) => ({ value: item.id, label: item.name || "이름 없음" }));
  const missing =
    current && !scenarios.some((item) => item.value === current)
      ? [{ value: current, label: "없는 시나리오" }]
      : [];
  return [{ value: NO_LOGIN, label: "없음" }, ...missing, ...scenarios];
}

function LoginField({
  project,
  value,
  onChange,
}: {
  project: ProjectContents;
  value: Id | undefined;
  onChange: (id: Id | null) => void;
}) {
  return (
    <Field label="로그인">
      <Select
        label="로그인 시나리오"
        value={value ?? NO_LOGIN}
        options={loginOptions(project, value)}
        onChange={(next) => onChange(next === NO_LOGIN ? null : next)}
      />
    </Field>
  );
}

interface NewRole {
  name: string;
  accountName: string;
  login: Id | null;
}

function NewRoleForm({
  id,
  project,
  value,
  onChange,
  onSubmit,
}: {
  id: string;
  project: ProjectContents;
  value: NewRole;
  onChange: (value: NewRole) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      id={id}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Field label="이름">
        <TextInput
          aria-label="이름"
          data-autofocus
          value={value.name}
          onChange={(name) => onChange({ ...value, name })}
        />
      </Field>
      <Field label="계정 아이디">
        <TextInput
          aria-label="테스트 계정 아이디"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          value={value.accountName}
          onChange={(accountName) => onChange({ ...value, accountName })}
        />
      </Field>
      <LoginField
        project={project}
        value={value.login ?? undefined}
        onChange={(login) => onChange({ ...value, login })}
      />
      {/* 입력칸에서 Enter로 만든다. */}
      <button type="submit" hidden />
      <p className="mt-2 text-label text-sub">
        비밀번호는 권한을 만든 뒤 이 창에서 등록합니다.
      </p>
    </form>
  );
}

function RoleFields({
  project,
  role,
  autoFocus,
  onChange,
}: {
  project: ProjectContents;
  role: RoleDocument;
  /** 창을 열면 이름에 초점을 둔다. */
  autoFocus: boolean;
  onChange: (change: RoleChange) => void;
}) {
  return (
    <>
      <Field label="이름">
        <TextField
          label="이름"
          data-autofocus={autoFocus || undefined}
          value={role.name}
          onCommit={(value) => {
            if (value.trim()) onChange({ name: value.trim() });
          }}
        />
      </Field>
      <Field label="계정 아이디">
        <TextField
          label="테스트 계정 아이디"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          value={role.accountName}
          onCommit={(value) => onChange({ accountName: value.trim() })}
        />
      </Field>
      <LoginField
        project={project}
        value={role.loginScenarioId}
        onChange={(loginScenarioId) => onChange({ loginScenarioId })}
      />
    </>
  );
}

function useProject(projectId: Id) {
  const contents = useWorkspace(workspaceContents);
  const view = useWorkspace((state) => state.view);
  const project = contents?.projects.find((item) => item.id === projectId);
  if (!(contents && project && view.phase === "open")) return null;
  return { contents, project, session: view.session };
}

function UsageRow({
  using,
  onDelete,
}: {
  using: number;
  onDelete: () => void;
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-line border-t pt-3">
      <p className="text-label text-sub">이 권한을 쓰는 시나리오 {using}개</p>
      <Button variant="text" onClick={onDelete}>
        권한 지우기
      </Button>
    </div>
  );
}

/** 권한을 만들거나 고치는 창. 새 권한은 만든 뒤 같은 창에서 비밀번호를 등록한다. */
export function RoleDialog({
  projectId,
  roleId,
  address,
  focus,
  reason,
  onClose,
  onSaved,
  onPasswordRegistered,
}: {
  projectId: Id;
  /** null이면 새 권한 */
  roleId: Id | null;
  /** 지금 시나리오에 실제로 쓸 검수 주소. 비밀번호의 출처가 된다. */
  address: string | null;
  /** 비밀번호 자리로 초점을 보낸다. */
  focus?: "password";
  /** 맨 위에 적는 이유 */
  reason?: string;
  onClose: () => void;
  onSaved?: (role: RoleDocument) => void;
  /** 비밀번호를 등록할 때마다 한 번 */
  onPasswordRegistered?: () => void;
}) {
  const [createdId, setCreatedId] = useState<Id | null>(null);
  const [draft, setDraft] = useState<NewRole>({
    name: "",
    accountName: "",
    login: null,
  });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const formId = useId();
  const id = roleId ?? createdId;
  const found = useProject(projectId);
  const lock = useWorkspace((state) => state.lock);
  if (!found) return null;
  const { contents, session, project } = found;
  const role = project.roles.find((item) => item.id === id);
  const using = project.scenarios.filter((item) => item.roleId === id).length;

  const create = async () => {
    const name = draft.name.trim();
    if (!name || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const made = await createRoleFile(projectId, {
        ...createRole(name, draft.accountName.trim()),
        ...(draft.login && { loginScenarioId: draft.login }),
      });
      setCreatedId(made.id);
      onSaved?.(made);
    } catch (error) {
      setFailure(errorLine(error));
    }
    setBusy(false);
  };

  const change = async (next: RoleChange) => {
    if (!id) return;
    setFailure(null);
    try {
      onSaved?.(await updateRole(projectId, id, next));
    } catch (error) {
      setFailure(errorLine(error));
    }
  };

  const remove = async () => {
    if (!id) return;
    setFailure(null);
    const why = await trashRole(projectId, id);
    if (why === null) onClose();
    else setFailure(why);
  };

  return (
    <>
      <Dialog
        open
        width={440}
        title={id ? "권한 고치기" : "새 권한"}
        cancelLabel={id ? "닫기" : "취소"}
        onClose={onClose}
        actions={
          !id && (
            <Button
              size="lg"
              variant="primary"
              type="submit"
              form={formId}
              disabledReason={
                draft.name.trim() ? undefined : "이름을 적어 주세요"
              }
            >
              권한 만들기
            </Button>
          )
        }
      >
        {reason && (
          <p className="mb-3 flex gap-1.5 break-keep">
            <Icon name="warning" size={14} className="mt-0.5 shrink-0" />
            {reason}
          </p>
        )}
        {!id && (
          <NewRoleForm
            id={formId}
            project={project}
            value={draft}
            onChange={setDraft}
            onSubmit={create}
          />
        )}
        {id && !role && <p>이 권한의 파일이 없습니다. 창을 닫아 주세요.</p>}
        {role && (
          <>
            <RoleFields
              project={project}
              role={role}
              autoFocus={!focus}
              onChange={change}
            />
            <PasswordSection
              projectId={projectId}
              roleId={role.id}
              address={address}
              takeFocus={focus === "password" || createdId !== null}
              onRegistered={onPasswordRegistered}
            />
            <UsageRow using={using} onDelete={() => setConfirming(true)} />
          </>
        )}
        {failure && (
          <p role="alert" className="mt-2 text-actual">
            {failure}
          </p>
        )}
      </Dialog>
      {confirming && role && (
        <DeleteDocumentDialog
          target={{ kind: "role", projectId, id: role.id }}
          name={role.name || "이름 없음"}
          noun="권한"
          blocked={lock?.deleting}
          session={session}
          contents={contents}
          onDelete={remove}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
