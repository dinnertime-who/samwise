import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright-core";
import { type Job, makePlan } from "./plan.ts";
import { type Message, type Request, requestSchema } from "./protocol.ts";
import { MissingFonts, runInspection } from "./run/run.ts";
import { Secrets } from "./run/secrets.ts";
import { selfCheck } from "./self-check.ts";

// 표준 출력에는 메시지만 적는다.
console.log = console.info = console.debug = console.error;
// Rust가 먼저 끝나면 쓰지 못한다.
process.stdout.on("error", () => {});

const bundleDir = join(dirname(fileURLToPath(import.meta.url)), "design-page");
const canceled = new AbortController();
let prepared: { job: Job; outputDir: string } | null = null;
let running: Promise<void> | null = null;
let secrets = new Secrets(null);
let checking: Browser | undefined;

function send(message: Message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

/** 오류 문구에는 입력한 값이 들어 있을 수 있다. 첫 줄만 비밀번호를 가려 보낸다. */
function fail(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  const [first = ""] = secrets.redact(text).split("\n");
  send({ type: "failed", message: first });
}

function prepare(request: Extract<Request, { type: "prepare" }>) {
  const plan = makePlan(request);
  if (!plan.ok) {
    send({ type: "refused", ...plan.refusal });
    return;
  }
  const { job, origins, account } = plan;
  prepared = { job, outputDir: request.outputDir };
  send({ type: "planned", plan: plan.plan, origins, account });
}

async function run({
  password,
  allowedOrigins,
}: Extract<Request, { type: "run" }>) {
  if (!prepared) throw new Error("계획을 만들기 전에는 실행하지 않습니다");
  const { job, outputDir } = prepared;
  secrets = new Secrets(password);
  try {
    const result = await runInspection(job, {
      password,
      allowedOrigins,
      outputDir,
      bundleDir,
      signal: canceled.signal,
      onProgress: (progress) => send({ type: "progress", progress }),
    });
    const type = result.outcome === "canceled" ? "canceled" : "finished";
    send({ type, result });
  } catch (error) {
    if (!(error instanceof MissingFonts)) throw error;
    send({
      type: "refused",
      problems: [],
      missingFonts: error.families,
      noUrl: false,
      nonLocalHost: null,
    });
  }
}

async function handle(request: Request) {
  switch (request.type) {
    case "selfCheck":
      send(
        await selfCheck((browser) => {
          checking = browser;
        }),
      );
      return;
    case "prepare":
      prepare(request);
      return;
    case "run":
      if (running) throw new Error("이미 검수하고 있습니다");
      running = run(request).catch(fail);
      return;
    case "cancel":
      canceled.abort();
      // 실행 중이면 `run`이 끝난 곳까지의 결과를 보낸다.
      if (!running) send({ type: "canceled", result: null });
  }
}

// 앞의 요청을 기다리지 않는다. 실행 중에도 취소를 바로 받는다.
const lines = createInterface({ input: process.stdin });

lines.on("line", (line) => {
  let request: Request;
  try {
    request = requestSchema.parse(JSON.parse(line));
  } catch {
    // 읽지 못한 줄에는 비밀번호가 있을 수 있어 옮기지 않는다.
    send({ type: "failed", message: "요청을 읽지 못했습니다" });
    return;
  }
  handle(request).catch(fail);
});

// 앱이 갑자기 꺼지면 표준 입력이 닫힌다. 남은 브라우저를 닫고 함께 끝낸다.
lines.on("close", async () => {
  canceled.abort();
  await Promise.all([running, checking?.close()]);
  // 적은 메시지가 잘리지 않게 다 쓴 뒤에 끝낸다.
  process.stdout.write("", () => process.exit(0));
});
