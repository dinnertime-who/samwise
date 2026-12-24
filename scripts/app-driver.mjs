// 개발용으로 빌드한 실제 앱을 켜고 조작한다. 먼저 `pnpm build:app-driver`로 앱을 빌드한다.
// 명령은 src-tauri/src/dev_driver.rs가 받는다.
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const APP = join(
  dirname(fileURLToPath(import.meta.url)),
  "../src-tauri/target/debug/samwise",
);

/** macOS의 키 번호. */
const KEYS = {
  Tab: [48, "\t"],
  Enter: [36, "\r"],
  Escape: [53, "\u001b"],
  Space: [49, " "],
  Backspace: [51, "\u007f"],
  ArrowLeft: [123, "\uf702"],
  ArrowRight: [124, "\uf703"],
  ArrowDown: [125, "\uf701"],
  ArrowUp: [126, "\uf700"],
  Delete: [117, "\uf728"],
  q: [12, "q"],
  w: [13, "w"],
  z: [6, "z"],
};

/**
 * 앱을 켠다. `home`을 주면 그 폴더를 홈으로 써서 사용자의 앱 데이터를 건드리지 않는다.
 */
export function launchApp({ home } = {}) {
  const env = home ? { ...process.env, HOME: realpathSync(home) } : process.env;
  const app = spawn(APP, ["--dev-driver"], {
    env,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const waiting = [];
  createInterface({ input: app.stdout }).on("line", (line) => {
    const { resolve, reject } = waiting.shift();
    const reply = JSON.parse(line);
    if ("error" in reply) reject(new Error(reply.error));
    else resolve(reply.ok);
  });
  const exited = new Promise((resolve) => app.on("exit", resolve));
  exited.then((code) => {
    for (const { reject } of waiting) {
      reject(new Error(`앱이 꺼졌습니다(${code})`));
    }
  });
  const send = (command) =>
    new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      app.stdin.write(`${JSON.stringify(command)}\n`);
    });

  /** 앱 화면에서 함수를 실행한다. 인자와 결과는 JSON으로 오간다. */
  const evaluate = (fn, ...args) =>
    send({
      type: "evaluate",
      script: `return (${fn})(...${JSON.stringify(args)})`,
    });

  /** 진짜 마우스 입력 하나. 좌표는 화면의 `clientX`, `clientY`다. */
  const mouse = (action, { x, y }, clickCount = 1) =>
    send({ type: "mouse", action, x, y, clickCount });
  const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
  const click = async (at, clickCount = 1) => {
    await mouse("down", at, clickCount);
    await mouse("up", at, clickCount);
    await pause();
  };

  return {
    evaluate,
    mouse,
    click,
    doubleClick: async (at) => {
      await click(at, 1);
      await click(at, 2);
    },
    /** 누른 채 `steps`번에 나눠 옮긴다. `release`가 거짓이면 떼지 않는다. */
    drag: async (from, to, { steps = 8, release = true } = {}) => {
      await mouse("down", from);
      for (let step = 1; step <= steps; step += 1) {
        const at = {
          x: from.x + ((to.x - from.x) * step) / steps,
          y: from.y + ((to.y - from.y) * step) / steps,
        };
        await mouse("drag", at);
        await pause();
      }
      if (release) await mouse("up", to);
      await pause();
    },
    snapshot: (path) => send({ type: "snapshot", path }),
    resize: (width, height) => send({ type: "resize", width, height }),
    closeWindow: () => send({ type: "closeWindow" }),
    /** 앱이 꺼지면 끝난다. */
    exited,
    press: (key, modifiers = []) => {
      const [keyCode, characters] = KEYS[key];
      return send({ type: "key", keyCode, characters, modifiers });
    },
    /** 초점이 있는 입력칸에 글자를 친다. 한글 조합은 거치지 않는다. */
    type: async (text) => {
      for (const characters of text) {
        await send({ type: "key", keyCode: 0, characters, modifiers: [] });
      }
    },
    /** 조건 함수가 참을 돌려줄 때까지 기다린다. */
    waitFor: async (fn, ...args) => {
      const until = Date.now() + 5000;
      while (Date.now() < until) {
        if (await evaluate(fn, ...args).catch(() => false)) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`기다리던 상태가 되지 않았습니다: ${fn}`);
    },
    close: () => {
      app.stdin.end();
      return exited;
    },
  };
}
