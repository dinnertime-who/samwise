import { createStore } from "zustand/vanilla";
import type {
  AppError,
  FontProblem,
  PasswordStatus,
  RecentWorkspace,
} from "../../../shared/api/index.ts";
import type { HashFont, ParseIssue } from "../../../shared/ui-spec/index.ts";
import {
  type CloseNotice,
  type EditorState,
  INITIAL_STATE,
} from "./editing/index.ts";
import type { Session } from "./session.ts";

/** 워크스페이스를 열지 못한 이유. */
export interface OpenFailure {
  /** 열려던 폴더 */
  path: string;
  error: AppError;
  /** 형식 검사에서 틀린 위치 */
  issues: ParseIssue[];
}

export type WorkspaceState =
  | { phase: "starting" }
  | { phase: "start"; error?: OpenFailure }
  | { phase: "opening"; name: string }
  | { phase: "open"; session: Session };

/**
 * 문서를 떠나는 길. `lost`는 연 폴더가 없어진 경우이고, `switch`는
 * 다른 프로젝트나 워크스페이스로 옮기는 경우다.
 */
export type LeaveIntent = "document" | "switch" | "close" | "lost";

export type LeaveChoice = "retry" | "discard" | "cancel";

/** 저장하지 못해 사용자에게 묻는 중. */
export interface LeavePrompt {
  intent: LeaveIntent;
  /** null이면 밖의 내용과 겹쳐 있다. */
  error: AppError | null;
  answer(choice: LeaveChoice): void;
}

/** 연 워크스페이스의 `fonts/`에서 읽어 문서에 등록한 글꼴 */
export interface FontState {
  /** 고를 수 있는 글꼴 이름 */
  families: string[];
  /** `fonts/`의 파일 전부. 읽기 전에는 null */
  files: HashFont[] | null;
  problems: FontProblem[];
  /** 읽었지만 WebView가 불러오지 못한 파일 */
  failed: string[];
}

export const NO_FONTS: FontState = {
  families: [],
  files: null,
  problems: [],
  failed: [],
};

/** 막혀 있는 이유 */
export interface ChangeLock {
  switching: string;
  deleting: string;
}

export interface WorkspaceStore {
  view: WorkspaceState;
  /** 최근 것부터. */
  recent: RecentWorkspace[];
  /** 지금 연 문서 */
  editing: EditorState;
  /** 다른 워크스페이스를 연 채로 있을 때, 열지 못한 이유 */
  switchFailure: OpenFailure | null;
  leavePrompt: LeavePrompt | null;
  /** 늘어나면 프로젝트 메뉴를 연다. */
  projectMenuRequest: number;
  /** 이미 봤거나 지나간 '닫았습니다' 알림 */
  dismissedNotice: CloseNotice | null;
  /** 작업 영역 위에 알릴 것 */
  alert: string | null;
  fonts: FontState;
  /** 권한 창에서 알게 된 비밀번호 상태. 비밀번호는 담지 않는다. */
  passwords: Record<string, PasswordStatus>;
  /** 있으면 지금은 프로젝트와 워크스페이스를 바꾸거나 지울 수 없다. */
  lock: ChangeLock | null;
}

export const workspaceStore = createStore<WorkspaceStore>()(() => ({
  view: { phase: "starting" },
  recent: [],
  editing: INITIAL_STATE,
  switchFailure: null,
  leavePrompt: null,
  projectMenuRequest: 0,
  alert: null,
  dismissedNotice: null,
  fonts: NO_FONTS,
  passwords: {},
  lock: null,
}));

export function sessionNow(): Session | null {
  const { view } = workspaceStore.getState();
  return view.phase === "open" ? view.session : null;
}

/** 연 워크스페이스가 있을 때만 바꾼다. */
export function updateSession(change: (session: Session) => Session): void {
  const session = sessionNow();
  if (!session) return;
  workspaceStore.setState({
    view: { phase: "open", session: change(session) },
  });
}
