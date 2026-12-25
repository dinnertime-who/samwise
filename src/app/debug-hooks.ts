import * as workspace from "../entities/workspace";
import * as api from "../shared/api";
import { queueFolder } from "../shared/lib/pick-folder";

/** 개발용 빌드에서 `scripts/app-driver.mjs`가 화면의 상태를 다룬다. */
export function exposeDebugHooks(): void {
  Object.assign(window, { samwise: { workspace, queueFolder, api } });
}
