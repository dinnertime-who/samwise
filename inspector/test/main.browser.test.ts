/* Rust가 실행하는 것과 같은 묶음을 띄워 표준 입출력으로 검수한다. */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { afterAll, beforeAll, expect, inject, it } from "vitest";
import type { Message, Request } from "../src/protocol.ts";
import { DEFAULT_PASSWORD, type Site, startSite } from "./site/server.ts";
import { prepareRequest } from "./workspace-request.ts";

let site: Site;
let outputDir: string;

beforeAll(async () => {
  site = await startSite({ brokenButton: true });
  outputDir = await mkdtemp(join(tmpdir(), "samwise-main-"));
});

afterAll(async () => {
  await site.close();
  await rm(outputDir, { recursive: true, force: true });
});

/** 검수기를 띄워 확인받은 것처럼 실행한다. `onWaiting`은 다음 페이지를 기다릴 때 불린다. */
async function converse(onWaiting: (child: Child) => void) {
  const child = spawn(process.execPath, [inject("inspectorMain")], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exited = new Promise<number | null>((resolve) =>
    child.on("exit", resolve),
  );
  const messages: Message[] = [];
  const send = (request: Request) =>
    child.stdin.write(`${JSON.stringify(request)}\n`);
  let stopped = 0;
  createInterface({ input: child.stdout }).on("line", (line) => {
    // 표준 출력에는 메시지만 있다.
    const message = JSON.parse(line) as Message;
    messages.push(message);
    if (message.type === "planned") {
      send({
        type: "run",
        password: DEFAULT_PASSWORD,
        allowedOrigins: message.origins,
      });
    }
    const waiting =
      message.type === "progress" &&
      message.progress.waitingFor?.includes("/dashboard");
    if (waiting && !stopped) {
      stopped = performance.now();
      onWaiting({ send, close: () => child.stdin.end() });
    }
    if (message.type === "canceled") child.stdin.end();
  });
  send(prepareRequest({ scenarioId: "login", url: site.url, outputDir }));
  const code = await exited;
  return { code, messages, took: performance.now() - stopped };
}

interface Child {
  send(request: Request): void;
  close(): void;
}

it("실행 중에 cancel을 바로 받는다", async () => {
  const { messages, code, took } = await converse((child) =>
    child.send({ type: "cancel" }),
  );
  expect(messages.at(-1)).toMatchObject({
    type: "canceled",
    result: { outcome: "canceled" },
  });
  expect(JSON.stringify(messages)).not.toContain(DEFAULT_PASSWORD);
  expect(code).toBe(0);
  // 기다리는 시간(10초)을 다 쓰지 않는다. Rust는 5초를 기다린다.
  expect(took).toBeLessThan(3000);
});

it("도중에 표준 입력이 닫히면 브라우저까지 끝낸다", async () => {
  const { code, took } = await converse((child) => child.close());
  expect(code).toBe(0);
  // Rust는 2초 뒤에 강제로 끝낸다.
  expect(took).toBeLessThan(2000);
});
