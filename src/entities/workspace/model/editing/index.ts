export {
  createEditor,
  type Editor,
  type EditorPorts,
  type LeaveResult,
  type Resolution,
  SAVE_DELAY_MS,
} from "./create-editor.ts";
export { HISTORY_LIMIT } from "./history.ts";
export { INITIAL_STATE, reduce } from "./reduce.ts";
export { hasUnsavedWork } from "./transitions.ts";
export type {
  BrokenReason,
  Closed,
  CloseNotice,
  Editing,
  EditorEvent,
  EditorState,
  Effect,
  Loaded,
  Outside,
  SaveStatus,
  Snapshot,
  Step,
} from "./types.ts";
