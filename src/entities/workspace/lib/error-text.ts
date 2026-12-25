import {
  type AppError,
  type AppErrorCode,
  isAppError,
  type ProblemReason,
} from "../../../shared/api/index.ts";
import type { Problem } from "../model/session.ts";

/** 읽지 못한 파일의 이유와 고치는 방법. */
export const REASON_TEXT: Record<ProblemReason, string> = {
  invalidId: "파일 이름이나 id가 영문 소문자와 숫자 1~64자가 아닙니다",
  idMismatch: "파일 이름과 안에 적힌 id가 다릅니다",
  symlink: "링크는 열지 않습니다. 링크를 실제 파일이나 폴더로 바꿔 주세요",
  unreadable:
    "파일을 읽지 못했습니다. 읽기 권한과 글자 인코딩(UTF-8)을 확인해 주세요",
  invalidJson: "JSON이 깨졌거나 formatVersion과 id가 없습니다",
  newerFormat: "앱보다 새로운 형식입니다. 앱을 업데이트해 주세요",
  duplicateProjectId: "다른 프로젝트 폴더와 id가 겹칩니다",
  missingProjectFile: "project.json이 없습니다",
};

/** 오류 코드마다 무엇이 잘못됐는지와 다음에 할 일. */
const ERROR_TEXT: Record<AppErrorCode, { message: string; next: string }> = {
  inspectorStart: {
    message: "검수기를 시작하지 못했습니다",
    next: "앱을 다시 켜 주세요",
  },
  inspectorStopped: {
    message: "검수기가 도중에 꺼졌습니다",
    next: "다시 시도해 주세요",
  },
  inspectorMessage: {
    message: "검수기의 메시지를 읽지 못했습니다",
    next: "다시 시도해 주세요",
  },
  inspectorBusy: {
    message: "이미 검수 중입니다",
    next: "끝나거나 취소한 뒤 다시 시도해 주세요",
  },
  browserDownloadBusy: {
    message: "이미 Chromium을 받고 있습니다",
    next: "",
  },
  browserDownload: {
    message: "Chromium을 받지 못했습니다",
    next: "네트워크를 확인하고 다시 받아 주세요",
  },
  passwordMissing: {
    message: "테스트 계정의 비밀번호가 없습니다",
    next: "비밀번호를 등록해 주세요",
  },
  passwordOriginMismatch: {
    message: "비밀번호를 등록한 출처가 검수 주소와 다릅니다",
    next: "비밀번호를 다시 등록해 주세요",
  },
  invalidAddress: {
    message: "http나 https 주소가 아닙니다",
    next: "검수 주소를 확인해 주세요",
  },
  secretStoreLocked: {
    message: "보안 저장소가 잠겨 있습니다",
    next: "'키체인 접근'에서 로그인 키체인의 잠금을 푼 뒤 다시 시도해 주세요",
  },
  secretStoreDenied: {
    message: "보안 저장소 접근이 거절되었습니다",
    next: "다시 시도해 접근을 허용해 주세요",
  },
  secretStore: {
    message: "보안 저장소를 열 수 없습니다",
    next: "다시 시도해 주세요",
  },
  deleteWhileInspecting: {
    message: "검수 중에는 지울 수 없습니다",
    next: "끝나거나 취소한 뒤 지워 주세요",
  },
  folderMissing: {
    message: "폴더를 찾을 수 없습니다",
    next: "폴더를 옮겼으면 '폴더 찾기'로 다시 이어 주세요",
  },
  notFolder: {
    message: "폴더가 아닙니다",
    next: "폴더나 workspace.samwise 파일을 골라 주세요",
  },
  notWorkspace: {
    message: "워크스페이스가 아닙니다. workspace.samwise이 없습니다",
    next: "이 폴더에 새로 만들거나 다른 폴더를 골라 주세요",
  },
  workspaceBroken: {
    message: "workspace.samwise을 열 수 없습니다",
    next: "파일을 고친 뒤 다시 열어 주세요. 이 파일은 덮어쓰지 않습니다",
  },
  newerFormat: {
    message: "앱보다 새로운 형식입니다",
    next: "앱을 업데이트해 주세요",
  },
  noWorkspace: {
    message: "연 워크스페이스가 없습니다",
    next: "워크스페이스를 다시 열어 주세요",
  },
  invalidName: {
    message: "폴더 이름으로 쓸 수 없습니다",
    next: "'/'와 '\\'를 빼고, '.'으로 시작하지 않게 적어 주세요",
  },
  invalidSpec: {
    message: "저장할 내용이 올바르지 않습니다",
    next: "앱을 다시 켜 주세요",
  },
  fileInvalid: {
    message: "파일을 열 수 없습니다",
    next: "파일을 고친 뒤 다시 시도해 주세요",
  },
  symlink: {
    message: "링크는 열거나 쓰지 않습니다",
    next: "실제 파일이나 폴더로 바꿔 주세요",
  },
  fileChanged: {
    message: "파일이 앱 밖에서 바뀌었습니다",
    next: "바뀐 내용을 확인하고 다시 시도해 주세요",
  },
  fileMissing: {
    message: "파일이 없습니다",
    next: "파일이나 폴더가 옮겨졌는지 확인해 주세요",
  },
  fileExists: {
    message: "같은 이름의 파일이 있습니다",
    next: "다른 폴더를 골라 주세요",
  },
  folderExists: {
    message: "같은 이름의 폴더가 있습니다",
    next: "이름을 바꾸거나 다른 위치를 골라 주세요",
  },
  alreadyWorkspace: {
    message: "이미 워크스페이스가 있습니다",
    next: "그 안에는 새로 만들 수 없으니 있는 것을 열어 주세요",
  },
  duplicateId: {
    message: "같은 id가 이미 있습니다",
    next: "겹친 파일을 확인해 주세요",
  },
  lastProject: {
    message: "마지막 프로젝트는 지울 수 없습니다",
    next: "프로젝트를 새로 만든 뒤 지워 주세요",
  },
  differentWorkspace: {
    message: "다른 워크스페이스의 폴더입니다",
    next: "그 워크스페이스로 따로 열 수 있습니다",
  },
  readFailed: {
    message: "읽지 못했습니다",
    next: "폴더의 읽기 권한을 확인해 주세요",
  },
  writeFailed: {
    message: "저장하지 못했습니다",
    next: "폴더의 쓰기 권한과 남은 용량을 확인해 주세요",
  },
  trashFailed: {
    message: "휴지통으로 옮기지 못했습니다. 아무것도 지우지 않았습니다",
    next: "폴더의 권한을 확인해 주세요",
  },
  unsupported: { message: "이 운영체제에서는 지원하지 않습니다", next: "" },
};

/** Rust의 메시지 끝에 붙는 경로나 원인. 없으면 빈 글자다. */
function detailOf({ message }: AppError): string {
  const at = message.indexOf(": ");
  return at < 0 ? "" : message.slice(at + 2);
}

export interface ErrorText {
  message: string;
  next: string;
  /** 경로나 운영체제가 알린 원인 */
  detail: string;
}

export function describeError(error: unknown): ErrorText {
  if (!isAppError(error)) {
    return {
      message: "요청을 처리하지 못했습니다",
      next: "",
      detail: String(error),
    };
  }
  const known = ERROR_TEXT[error.code];
  // Rust가 알려 준 이유가 있으면 그것이 더 정확하다.
  const reason =
    error.code === "workspaceBroken" && error.reason
      ? REASON_TEXT[error.reason]
      : "";
  return {
    ...known,
    message: reason ? `${known.message}. ${reason}` : known.message,
    detail: detailOf(error),
  };
}

/** 한 줄로 이은 문구. */
export function errorLine(error: unknown): string {
  const { message, next, detail } = describeError(error);
  return [message, detail, next].filter(Boolean).join(". ");
}

export function problemText(problem: Problem): { where: string; why: string } {
  if (problem.type === "file") {
    return { where: problem.path, why: REASON_TEXT[problem.reason] };
  }
  const { ref, issues, projectFolder } = problem;
  const file = "id" in ref ? `${ref.id}.json` : `${ref.kind}.json`;
  const issue = issues[0];
  const why = issue
    ? [issue.path, issue.message].filter(Boolean).join(": ")
    : "형식에 맞지 않습니다";
  return {
    where: projectFolder ? `${projectFolder}의 ${file}` : file,
    why,
  };
}
