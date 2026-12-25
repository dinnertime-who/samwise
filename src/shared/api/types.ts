/** 영문 소문자와 숫자 1~64자. */
export type Id = string;

/** 명세 파일 하나를 가리키는 값. 경로는 Rust가 만든다. */
export type SpecRef =
  | { kind: "workspace" }
  | { kind: "project"; projectId: Id }
  /** `projectId`가 null이면 워크스페이스 컴포넌트다. */
  | { kind: "component"; projectId: Id | null; id: Id }
  | { kind: "page" | "role" | "scenario"; projectId: Id; id: Id };

export interface SpecFile {
  ref: SpecRef;
  hash: string;
  /** 파일이 바뀐 시각(ms). */
  modifiedAt: number;
  text: string;
}

export interface SavedSpec {
  hash: string;
  modifiedAt: number;
}

export type ProblemReason =
  | "invalidId"
  | "idMismatch"
  | "symlink"
  | "unreadable"
  | "invalidJson"
  | "newerFormat"
  | "duplicateProjectId"
  | "missingProjectFile";

export interface FileProblem {
  /** 워크스페이스 기준 경로. */
  path: string;
  reason: ProblemReason;
  projectFolder: string | null;
}

export interface ProjectEntry {
  folder: string;
  /** `project.json`을 읽지 못했으면 null. */
  id: Id | null;
}

export interface OpenedWorkspace {
  path: string;
  workspace: SpecFile;
  projects: ProjectEntry[];
  /** `workspace.samwise`을 뺀, 열 수 있는 파일. */
  files: SpecFile[];
  problems: FileProblem[];
}

/** 앱 밖에서 바뀐 것. */
export interface WorkspaceChanged {
  changed: SpecRef[];
  removed: SpecRef[];
  /** 프로젝트나 열지 못한 파일의 목록이 달라졌다. `reloadWorkspace`로 다시 읽는다. */
  needsReload: boolean;
  workspaceMissing: boolean;
  /** `fonts/`의 글꼴 파일이 달라졌다. `listFonts`로 다시 읽는다. */
  fontsChanged: boolean;
}

export interface RecentWorkspace {
  id: Id;
  name: string;
  path: string;
  projectCount: number;
  missing: boolean;
  lastProjectId: Id | null;
}

export interface ComponentListState {
  scope: "all" | "workspace" | "project";
  sort: "category" | "name" | "modified";
}

export interface OnboardingState {
  tour: "new" | "done";
  checklist: "open" | "hidden";
  done: string[];
}

export interface AppState {
  /** 최근 것부터. */
  recentWorkspaces: RecentWorkspace[];
  lastWorkspacePath: string | null;
  componentList: ComponentListState;
  onboarding: OnboardingState;
}

/** 보낸 값만 통째로 바뀐다. */
export type AppStatePatch = Partial<
  Pick<AppState, "componentList" | "onboarding">
>;

export interface FontFile {
  /** 타이포그래피 가족 이름, 없으면 가족 이름. */
  family: string;
  /** 가변 글꼴이 아니면 `weightMax`와 같다. */
  weightMin: number;
  weightMax: number;
  italic: boolean;
  fileName: string;
  /** 파일 내용의 sha256. */
  hash: string;
  /** 앱 화면에서 글꼴을 불러오는 주소. */
  url: string;
}

export interface FontProblem {
  /** `fonts/` 안의 파일 이름. 폴더를 열지 못했으면 `fonts`. */
  fileName: string;
  reason: "unreadable" | "symlink" | "unsupported";
}

export interface FontList {
  fonts: FontFile[];
  problems: FontProblem[];
}
