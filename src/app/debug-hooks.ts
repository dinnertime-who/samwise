import * as workspace from "../entities/workspace";
import * as api from "../shared/api";
import { queueFolder } from "../shared/lib/pick-folder";
import * as uiSpec from "../shared/ui-spec";

/** 개발용 빌드에서 `scripts/app-driver.mjs`가 화면의 상태를 다룬다. */
export function exposeDebugHooks(): void {
  Object.assign(window, { samwise: { workspace, uiSpec, queueFolder, api } });
}
