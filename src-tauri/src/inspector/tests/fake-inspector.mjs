// 약속대로 말하는 가짜 검수기. 어떻게 움직일지는 시나리오 id로 고른다.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

// 실제 검수기가 띄우는 브라우저 자리. 남는 프로세스가 없는지 확인할 수 있게 pid를 적는다.
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
  stdio: "ignore",
});
child.unref();
writeFileSync(
  join(process.env.PLAYWRIGHT_BROWSERS_PATH, "pids"),
  `${process.pid} ${child.pid}`,
);

let prepare;

function finish(run) {
  writeFileSync(
    join(prepare.outputDir, "result.json"),
    JSON.stringify({
      prepare,
      run,
      fontTexts: prepare.fonts.map((font) => readFileSync(font.path, "base64")),
    }),
  );
}

function onPrepare(message) {
  prepare = message;
  const mode = message.scenarioId;
  if (mode === "refuse") {
    send({ type: "refused", problems: [], missingFonts: ["X"], noUrl: false });
  } else if (mode === "silent") {
    return;
  } else {
    send({
      type: "planned",
      plan: { approval: { mode }, display: null },
      origins:
        mode === "remote"
          ? ["http://localhost:3000", "https://example.com"]
          : ["http://localhost:3000", "http://127.0.0.1:4000"],
      account: mode === "anonymous" ? null : { roleId: "admin" },
    });
  }
}

function onRun(run) {
  const mode = prepare.scenarioId;
  const progress = (phase) =>
    send({ type: "progress", progress: { stepId: "s1", phase, since: 0 } });
  if (mode === "laterefuse") {
    send({ type: "refused", problems: [], missingFonts: ["Y"], noUrl: false });
    return;
  }
  progress("opening");
  if (mode === "crash") {
    process.exit(1);
  } else if (mode === "garbage") {
    process.stdout.write(`not json ${run.password}\n`);
  } else if (mode === "failed") {
    send({ type: "failed", message: `fill("${run.password}") timed out` });
  } else if (mode === "noresult") {
    send({ type: "finished", result: {} });
  } else if (mode !== "cancel" && mode !== "stuck") {
    progress("comparing");
    finish(run);
    send({ type: "finished", result: {} });
  }
}

const lines = createInterface({ input: process.stdin });
lines.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.type === "prepare") onPrepare(message);
  if (message.type === "run") onRun(message);
  if (message.type === "cancel" && prepare.scenarioId !== "stuck") {
    send({ type: "canceled", result: { pages: 1 } });
  }
});
lines.on("close", () => {
  // 'stuck'은 입력이 닫혀도 끝나지 않는다.
  if (prepare?.scenarioId === "stuck") setInterval(() => {}, 1000);
  else process.exit(0);
});
