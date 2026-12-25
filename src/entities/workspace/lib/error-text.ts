import {
  type AppError,
  type AppErrorCode,
  type BrokenReason,
  isAppError,
} from "../../../shared/api/index.ts";

/** 워크스페이스 파일을 읽지 못한 이유와 고치는 방법 */
const REASON_TEXT: Record<BrokenReason, string> = {
  invalidId: "id가 영문 소문자와 숫자 1~64자가 아닙니다",
  symlink: "링크는 열지 않습니다. 링크를 실제 파일로 바꿔 주세요",
  unreadable:
    "파일을 읽지 못했습니다. 읽기 권한과 글자 인코딩(UTF-8)을 확인해 주세요",
  invalidJson: "JSON이 깨졌거나 formatVersion이 없습니다",
};

/** 오류 코드마다 무엇이 잘못됐는지와 다음에 할 일 */
const ERROR_TEXT: Record<AppErrorCode, { message: string; next: string }> = {
  folderMissing: {
    message: "폴더를 찾을 수 없습니다",
    next: "폴더를 옮겼으면 '폴더 찾기'로 다시 이어 주세요",
  },
  notFolder: {
    message: "폴더가 아닙니다",
    next: "폴더나 workspace.samwise 파일을 골라 주세요",
  },
  notWorkspace: {
    message: "워크스페이스가 아닙니다. workspace.samwise가 없습니다",
    next: "이 폴더에 새로 만들거나 다른 폴더를 골라 주세요",
  },
  workspaceBroken: {
    message: "workspace.samwise를 열 수 없습니다",
    next: "파일을 고친 뒤 다시 열어 주세요. 이 파일은 덮어쓰지 않습니다",
  },
  newerFormat: {
    message: "앱보다 새로운 형식입니다",
    next: "앱을 업데이트해 주세요",
  },
  invalidName: {
    message: "폴더 이름으로 쓸 수 없습니다",
    next: "'/'와 '\\'를 빼고, '.'으로 시작하지 않게 적어 주세요",
  },
  folderExists: {
    message: "같은 이름의 폴더가 있습니다",
    next: "이름을 바꾸거나 다른 위치를 골라 주세요",
  },
  alreadyWorkspace: {
    message: "이미 워크스페이스가 있습니다",
    next: "그 안에는 새로 만들 수 없으니 있는 것을 열어 주세요",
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
};

/** Rust의 메시지 끝에 붙는 경로나 원인. 없으면 빈 글자다. */
function detailOf({ message }: AppError): string {
  const at = message.indexOf(": ");
  return at < 0 ? "" : message.slice(at + 2);
}

export type ErrorText = {
  message: string;
  next: string;
  /** 경로나 운영체제가 알린 원인 */
  detail: string;
};

export function describeError(error: unknown): ErrorText {
  if (!isAppError(error)) {
    return {
      message: "요청을 처리하지 못했습니다",
      next: "",
      detail: String(error),
    };
  }
  const { message, next } = ERROR_TEXT[error.code];
  return {
    message: error.reason
      ? `${message}. ${REASON_TEXT[error.reason]}`
      : message,
    next,
    detail: detailOf(error),
  };
}

/** 한 줄로 이은 문구 */
export function errorLine(error: unknown): string {
  const { message, next, detail } = describeError(error);
  return [message, detail, next].filter(Boolean).join(". ");
}
