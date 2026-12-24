/* 확인받은 계획을 실행해 결과 폴더를 채운다. */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { type Browser, chromium } from "playwright-core";
import {
  type ActionFailure,
  type PageResult,
  type Progress,
  RESULT_FORMAT_VERSION,
  type RunResult,
} from "../../../src/shared/inspection/index.ts";
import { startDesignServer } from "../design/server.ts";
import type { Job } from "../plan.ts";
import { missingDeviceFonts } from "./device-fonts.ts";
import { expectationsOf, joinPath } from "./page-step.ts";
import { Reporter } from "./progress.ts";
import { Secrets } from "./secrets.ts";
import type { Session } from "./session.ts";
import { Stop } from "./stop.ts";
import { positionAt, walk } from "./walk.ts";
import { Watch } from "./watch.ts";

export const RESULT_FILE = "result.json";
const SCALE = 2;

export interface Timings {
  /** 기대 결과와 행동의 대상을 기다리는 시간 */
  expectMs: number;
  /** 값을 읽을 준비를 기다리는 시간 */
  settleMs: number;
  stableMs: number;
  screenshotMs: number;
}

export const TIMINGS: Timings = {
  expectMs: 10_000,
  settleMs: 10_000,
  stableMs: 500,
  screenshotMs: 30_000,
};

/** 기기에도 `fonts/`에도 없는 글꼴이 있다. 검수할 주소는 열지 않았다. */
export class MissingFonts extends Error {
  constructor(readonly families: string[]) {
    super("글꼴이 없습니다");
  }
}

export interface RunOptions {
  password: string | null;
  allowedOrigins: string[];
  outputDir: string;
  /** 설계 페이지 번들의 폴더 */
  bundleDir: string;
  /** 취소. 하던 기다림을 바로 멈춘다 */
  signal: AbortSignal;
  onProgress(progress: Progress): void;
  timings?: Partial<Timings>;
}

async function failureOf(
  session: Session,
  { reason }: Stop,
): Promise<ActionFailure> {
  const { page, job, secrets, timings, options, watch, position } = session;
  const { login, at, step, actions, met } = position;
  const name = "stopped.png";
  const saved = await secrets
    .capture(page, join(options.outputDir, name), timings.screenshotMs)
    .catch(() => false);
  const shown = [
    { type: "path" as const, path: step.path },
    ...step.display.expectations,
  ];
  const url = page.url();
  return {
    login,
    at,
    reason,
    actions,
    expectations: expectationsOf(step).map((_, index) => ({
      ...(shown[index] as (typeof shown)[number]),
      met: met[index] ?? false,
    })),
    url:
      reason.kind === "unreachable"
        ? watch.address(joinPath(job.url, step.path))
        : watch.address(url),
    screenshot: saved ? name : null,
  };
}

async function launch(signal: AbortSignal): Promise<Browser> {
  const browser = await chromium.launch();
  const close = () => browser.close().catch(() => {});
  if (signal.aborted) await close();
  signal.addEventListener("abort", close, { once: true });
  return browser;
}

/** 동작 실패면 그것을, 끝까지 갔으면 null을 돌려준다. 취소하면 던진다. */
async function walkAll(
  job: Job,
  options: RunOptions,
  pages: PageResult[],
): Promise<ActionFailure | null> {
  const { signal, allowedOrigins, password, onProgress } = options;
  const origins = new Set(
    [new URL(job.url).origin].filter((origin) =>
      allowedOrigins.includes(origin),
    ),
  );
  const fonts = await Promise.all(
    job.fonts.map(async ({ path, ...font }) => ({
      ...font,
      bytes: await readFile(path),
    })),
  );
  const server = await startDesignServer({
    bundleDir: options.bundleDir,
    pages: job.pages,
    fonts,
  });
  let browser: Browser | undefined;
  const reporter = new Reporter(onProgress);
  try {
    browser = await launch(signal);
    const missing = await missingDeviceFonts(browser, job.deviceFonts);
    if (missing.length > 0) throw new MissingFonts(missing);
    const settings = { viewport: job.viewport, deviceScaleFactor: SCALE };
    const context = await browser.newContext(settings);
    const page = await context.newPage();
    const designContext = await browser.newContext(settings);
    const design = await designContext.newPage();
    await design.goto(server.url);
    const secrets = new Secrets(password);
    const [first] = job.login.length > 0 ? job.login : job.steps;
    if (!first) throw new Error("실행할 단계가 없습니다");
    const session: Session = {
      job,
      options,
      timings: { ...TIMINGS, ...options.timings },
      page,
      design,
      watch: new Watch(context, page, origins, secrets),
      secrets,
      reporter,
      sleep: (ms) => delay(ms, undefined, { signal }),
      position: positionAt(first, job.login.length > 0, null),
      pages,
    };
    try {
      // 확인받지 않은 출처의 검수 주소는 열지 않는다.
      if (!origins.has(new URL(job.url).origin)) {
        throw new Stop({
          kind: "otherOrigin",
          url: session.watch.address(job.url),
        });
      }
      await walk(session, job.login, true);
      await walk(session, job.steps, false);
      return null;
    } catch (error) {
      if (signal.aborted || !(error instanceof Stop)) throw error;
      return await failureOf(session, error);
    }
  } finally {
    reporter.close();
    await browser?.close();
    await server.close();
  }
}

const verdictOf = (passed: boolean) => (passed ? "passed" : "failed");

export async function runInspection(
  job: Job,
  options: RunOptions,
): Promise<RunResult> {
  const startedAt = Date.now();
  const pages: PageResult[] = job.steps.map(({ stepId, pageId, pageName }) => ({
    stepId,
    pageId,
    pageName,
    verdict: "unknown",
    screen: null,
  }));
  let failure: ActionFailure | null = null;
  let canceled = false;
  try {
    failure = await walkAll(job, options, pages);
  } catch (error) {
    if (!options.signal.aborted) throw error;
    canceled = true;
  }
  if (options.signal.aborted) canceled = true;
  if (failure && !failure.login && failure.at.type === "page") {
    const { stepId } = failure.at;
    const failed = pages.find((page) => page.stepId === stepId);
    if (failed) failed.verdict = "failed";
  }
  const passed = !failure && pages.every((page) => page.verdict === "passed");
  const result: RunResult = {
    formatVersion: RESULT_FORMAT_VERSION,
    outcome: canceled ? "canceled" : "finished",
    startedAt,
    finishedAt: Date.now(),
    url: job.url,
    accountName: job.accountName,
    specHash: job.specHash,
    viewport: job.viewport,
    deviceScaleFactor: SCALE,
    verdict: canceled ? null : verdictOf(passed),
    uncheckedCount: pages.reduce(
      (sum, page) => sum + (page.screen?.unchecked.length ?? 0),
      0,
    ),
    failure,
    pages,
  };
  await writeFile(
    join(options.outputDir, RESULT_FILE),
    `${JSON.stringify(result)}\n`,
  );
  return result;
}
