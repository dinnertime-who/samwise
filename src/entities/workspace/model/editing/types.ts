import type {
  AppError,
  ProblemReason,
  SpecRef,
} from "../../../../shared/api/index.ts";
import type {
  AnyDocument,
  DocumentKind,
  DocumentOfKind,
  ParseIssue,
} from "../../../../shared/ui-spec/index.ts";

export interface Loaded<K extends DocumentKind = DocumentKind> {
  ref: SpecRef;
  hash: string;
  modifiedAt: number;
  document: DocumentOfKind<K>;
}

/** 문서와 그 문서를 `serializeDocument`로 적은 글자. */
export interface Snapshot {
  document: AnyDocument;
  text: string;
}

/**
 * 디스크에 있다고 아는 것. 저장은 언제나 `hash`를 기대 해시로 보낸다.
 * `hash`가 null이면 파일이 없고, `text`가 null이면 내용을 모른다.
 */
export interface Disk {
  hash: string | null;
  text: string | null;
}

export type BrokenReason = ProblemReason | "invalidDocument";

export interface OutsideChanged {
  kind: "changed";
  hash: string;
  modifiedAt: number;
  snapshot: Snapshot;
}

export interface OutsideBroken {
  kind: "broken";
  reason: BrokenReason;
  issues: ParseIssue[];
  /** null이면 덮어쓸 수 없는 파일이다(새 형식, 링크 등). */
  hash: string | null;
}

export type Outside = OutsideChanged | OutsideBroken | { kind: "deleted" };

export type SaveStatus =
  /** 화면의 내용이 디스크와 같다. */
  | { type: "saved" }
  | { type: "waiting" }
  /** `recheck`는 저장하는 동안 밖에서 알림이 와서, 끝나면 다시 읽어야 한다는 뜻이다. */
  | { type: "saving"; snapshot: Snapshot; recheck: boolean }
  /** 밖의 파일을 읽는 중. 이 동안에는 저장하지 않는다. */
  | { type: "checking"; readId: number }
  | { type: "failed"; error: AppError }
  /** `readId`가 있으면 밖의 파일을 다시 읽는 중이다. */
  | { type: "conflict"; outside: Outside; readId: number | null };

export interface Editing {
  phase: "editing";
  /** 문서를 열 때마다 는다. 앞 문서의 늦은 결과를 거른다. */
  session: number;
  ref: SpecRef;
  draft: Snapshot;
  base: Disk;
  past: Snapshot[];
  future: Snapshot[];
  coalesceKey: string | null;
  save: SaveStatus;
  lastReadId: number;
}

/** 고치지 않은 문서를 밖의 변경 때문에 닫은 이유. */
export type CloseNotice =
  | { ref: SpecRef; reason: "deleted" }
  | { ref: SpecRef; reason: "broken"; outside: OutsideBroken };

export interface Closed {
  phase: "closed";
  session: number;
  notice: CloseNotice | null;
}

export type EditorState = Closed | Editing;

/** 저장이나 읽기의 결과가 어느 문서, 몇 번째 읽기의 것인지. */
interface ReadTicket {
  session: number;
  readId: number;
}

export type ReadResult =
  | OutsideChanged
  | OutsideBroken
  | { kind: "deleted" }
  | { kind: "error"; error: AppError };

export type EditorEvent =
  | { type: "open"; ref: SpecRef; hash: string; snapshot: Snapshot }
  | { type: "edit"; snapshot: Snapshot; coalesceKey: string | null }
  | { type: "endCoalescing" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "timerElapsed" }
  | { type: "saveNow" }
  | { type: "retry" }
  | { type: "saved"; session: number; hash: string }
  | { type: "saveFailed"; session: number; error: AppError }
  | { type: "outsideNotified" }
  | ({ type: "outsideRead"; result: ReadResult } & ReadTicket)
  | { type: "loadOutside" }
  | { type: "keepMine" }
  | { type: "saveAgain" }
  | { type: "close" }
  | { type: "discard" };

export type Effect =
  | {
      type: "save";
      session: number;
      ref: SpecRef;
      snapshot: Snapshot;
      expectedHash: string | null;
    }
  | ({ type: "read"; ref: SpecRef; draftText: string } & ReadTicket)
  | { type: "startTimer" }
  | { type: "cancelTimer" };

export interface Step {
  state: EditorState;
  effects: Effect[];
}
