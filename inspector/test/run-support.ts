/* 로그인 사이트를 띄워 검수 한 번을 실행하는 도우미 */
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, expect, inject } from "vitest";
import type { Box, Progress } from "../../src/shared/inspection/index.ts";
import { makePlan } from "../src/plan.ts";
import { type RunOptions, runInspection } from "../src/run/run.ts";
import { MASK_COLOR } from "../src/run/secrets.ts";
import {
  DEFAULT_PASSWORD,
  type SiteOptions,
  startSite,
} from "./site/server.ts";
import { launch } from "./support.ts";
import { prepareRequest, type RequestOptions } from "./workspace-request.ts";

export const WRONG = "Wrong-pass 7&=?";

let browser: Browser;
let folder: string;

beforeAll(async () => {
  browser = await launch();
  folder = await mkdtemp(join(tmpdir(), "samwise-run-"));
});

afterAll(async () => {
  await browser?.close();
  await rm(folder, { recursive: true, force: true });
});

interface Inspect extends Partial<Omit<RunOptions, "onProgress">> {
  scenarioId?: string;
  site?: SiteOptions;
  edit?: RequestOptions["edit"];
  onProgress?(progress: Progress): void;
}

export async function inspect({
  scenarioId = "login",
  site: options,
  edit,
  onProgress,
  ...over
}: Inspect = {}) {
  const site = await startSite(options);
  const outputDir = await mkdtemp(join(folder, "out-"));
  try {
    const request = prepareRequest({ scenarioId, url: site.url, edit });
    const plan = makePlan(request);
    if (!plan.ok) throw new Error(JSON.stringify(plan.refusal));
    const progress: Progress[] = [];
    const result = await runInspection(plan.job, {
      password: DEFAULT_PASSWORD,
      allowedOrigins: plan.origins,
      outputDir,
      bundleDir: inject("designBundle"),
      signal: new AbortController().signal,
      timings: { expectMs: 2500, settleMs: 2500, stableMs: 200 },
      ...over,
      onProgress: (one) => {
        progress.push(one);
        onProgress?.(one);
      },
    });
    return { result, progress, outputDir, received: site.received };
  } finally {
    await site.close();
  }
}

export type Outcome = Awaited<ReturnType<typeof inspect>>["result"];

export const verdicts = (result: Outcome) =>
  result.pages.map((page) => page.verdict);

export const differences = (result: Outcome) =>
  result.pages.flatMap((page) =>
    (page.screen?.failures ?? []).map((failure) =>
      failure.kind === "valueMismatch"
        ? `${page.pageId} ${failure.path}.${failure.property} ${JSON.stringify(failure.design)} ${JSON.stringify(failure.actual)}`
        : `${page.pageId} ${JSON.stringify(failure)}`,
    ),
  );

/** 상자 안 다섯 점의 색. 이미지는 CSS px의 두 배다. */
export async function colorsIn(file: string, box: Box): Promise<string[]> {
  const png = (await readFile(file)).toString("base64");
  const points = [0.02, 0.25, 0.5, 0.75, 0.98].map((at) => [
    Math.round((box.x + box.width * at) * 2),
    Math.round((box.y + box.height / 2) * 2),
  ]);
  const page = await browser.newPage();
  try {
    return await page.evaluate(
      async ({ png, points }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("canvas를 쓸 수 없습니다");
        context.drawImage(image, 0, 0);
        return points.map(([x = 0, y = 0]) => {
          const [r = 0, g = 0, b = 0] = context.getImageData(x, y, 1, 1).data;
          return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
        });
      },
      { png, points },
    );
  } finally {
    await page.close();
  }
}

export const masked = Array(5).fill(MASK_COLOR);

/** 결과 파일과 진행 메시지의 어디에도 비밀번호가 없다. */
export async function expectNoPassword(
  { outputDir, progress }: { outputDir: string; progress: Progress[] },
  password: string,
) {
  for (const name of await readdir(outputDir)) {
    const content = await readFile(join(outputDir, name));
    expect(content.includes(password), name).toBe(false);
  }
  expect(JSON.stringify(progress)).not.toContain(password);
}
