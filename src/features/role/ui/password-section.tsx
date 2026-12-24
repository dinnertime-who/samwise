import { useEffect, useRef, useState } from "react";
import {
  errorLine,
  notePasswordStatus,
  originOf,
  type PasswordText,
  passwordText,
} from "../../../entities/workspace";
import {
  type PasswordStatus,
  passwordStatus,
  registerPassword,
  removePassword,
} from "../../../shared/api";
import { Button, Icon, SectionTitle } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { PasswordForm } from "./password-form.tsx";

function StatusText({ text }: { text: PasswordText }) {
  return (
    <div role="status" className="flex gap-1.5">
      <Icon
        name={text.tone === "ok" ? "check" : "warning"}
        size={14}
        className="mt-0.5 shrink-0"
      />
      <div className="min-w-0 break-keep">
        <p className="font-semibold">{text.summary}</p>
        {text.details.map((line) => (
          <p key={line} className="break-words text-xs text-muted-foreground">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}

/** 창을 열 때 한 번 상태를 묻고, 등록과 지우기 뒤에 갱신한다. */
function usePassword(projectId: Id, roleId: Id) {
  const [status, setStatus] = useState<PasswordStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const alive = useRef(true);

  /** 참이면 해냈고 창이 아직 열려 있다. */
  const run = async (task: () => Promise<PasswordStatus>): Promise<boolean> => {
    setFailure(null);
    try {
      const next = await task();
      notePasswordStatus(projectId, roleId, next);
      if (alive.current) setStatus(next);
      return alive.current;
    } catch (error) {
      if (alive.current) setFailure(errorLine(error));
      return false;
    }
  };

  const read = () => run(() => passwordStatus(projectId, roleId));
  const register = (password: string, address: string) =>
    run(() => registerPassword({ projectId, roleId, password, address }));
  const remove = () =>
    run(async () => {
      await removePassword(projectId, roleId);
      return { state: "missing" };
    });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return { status, failure, read, register, remove };
}

/** 첫 조작 요소로 초점을 보낸다. 없으면 이 자리에 둔다. */
function useSectionFocus() {
  const section = useRef<HTMLElement>(null);
  const [request, setRequest] = useState(0);
  useEffect(() => {
    if (!request) return;
    const target =
      section.current?.querySelector<HTMLElement>("input, button") ??
      section.current;
    target?.focus();
  }, [request]);
  return { section, focusHere: () => setRequest((count) => count + 1) };
}

/** 비밀번호의 상태와 등록, 바꾸기, 지우기 */
export function PasswordSection({
  projectId,
  roleId,
  address,
  takeFocus,
  onRegistered,
}: {
  projectId: Id;
  roleId: Id;
  address: string | null;
  /** 상태를 알게 되면 이 자리로 초점을 보낸다. */
  takeFocus: boolean;
  onRegistered?: () => void;
}) {
  const { status, failure, read, register, remove } = usePassword(
    projectId,
    roleId,
  );
  const { section, focusHere } = useSectionFocus();
  // 비밀번호 때문에 연 창이면 바로 칠 수 있게 한다.
  const [changing, setChanging] = useState(takeFocus);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 창을 열 때 한 번만 묻는다
  useEffect(() => {
    void read().then((done) => done && takeFocus && focusHere());
  }, [projectId, roleId]);

  const origin = originOf(address);
  const registered = status?.state === "registered";
  const entering =
    origin !== null &&
    (status?.state === "missing" || (registered && changing));

  const submit = async (password: string) => {
    if (address === null || !(await register(password, address))) return false;
    setChanging(false);
    focusHere();
    onRegistered?.();
    return true;
  };

  const change = (next: boolean) => {
    setChanging(next);
    focusHere();
  };

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label="비밀번호"
      className="mt-3 min-h-24 border-border border-t pt-3"
    >
      <SectionTitle>비밀번호</SectionTitle>
      {!status && !failure && (
        <p className="text-muted-foreground">
          보안 저장소를 확인하는 중입니다.
        </p>
      )}
      {status && <StatusText text={passwordText(status, address)} />}
      {status && status.state !== "unavailable" && origin === null && (
        <p className="mt-1.5 break-keep text-xs">
          검수 주소가 없어 등록할 수 없습니다. 시나리오 설정이나 프로젝트
          설정에서 검수 주소를 정해 주세요.
        </p>
      )}
      {entering && (
        <PasswordForm
          origin={origin}
          action={registered ? "바꾸기" : "등록"}
          onSubmit={submit}
          onCancel={registered ? () => change(false) : undefined}
        />
      )}
      {registered && !changing && (
        <div className="mt-2 flex gap-2">
          <Button
            disabledReason={
              origin === null ? "검수 주소를 먼저 정해 주세요" : undefined
            }
            onClick={() => change(true)}
          >
            바꾸기
          </Button>
          <Button onClick={() => void remove().then(focusHere)}>지우기</Button>
        </div>
      )}
      {status?.state === "unavailable" && (
        <Button className="mt-2" onClick={() => void read().then(focusHere)}>
          다시 확인
        </Button>
      )}
      {failure && (
        <p role="alert" className="mt-2 text-actual">
          {failure}
        </p>
      )}
    </section>
  );
}
