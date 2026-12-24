import type { Page } from "playwright-core";
import type {
  ActionFailure,
  FailureAt,
  PageResult,
} from "../../../src/shared/inspection/index.ts";
import type { FlowStep, Job } from "../plan.ts";
import type { Screenful } from "./page-step.ts";
import type { Reporter } from "./progress.ts";
import type { RunOptions, Timings } from "./run.ts";

/** 지금 실행하는 자리. 멈추면 여기서 실패가 난 것이다. */
export interface Position {
  login: boolean;
  at: FailureAt;
  /** 도착하려는 단계 */
  step: FlowStep;
  actions: ActionFailure["actions"];
  met: boolean[];
}

export interface Session extends Screenful {
  job: Job;
  options: RunOptions;
  timings: Timings;
  design: Page;
  reporter: Reporter;
  position: Position;
  pages: PageResult[];
}
