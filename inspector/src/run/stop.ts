import type { ActionFailureReason } from "../../../src/shared/inspection/index.ts";

/** 동작 실패. 더 실행하지 않는다. */
export class Stop extends Error {
  constructor(readonly reason: ActionFailureReason) {
    super(reason.kind);
  }
}
