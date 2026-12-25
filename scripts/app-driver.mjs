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

const KOREAN = "com.apple.inputmethod.Korean.2SetKorean";
// 두벌식에서 자모가 놓인 자리. 대문자는 Shift와 함께 누른다.
const ONSETS = "r R s e E f a q Q t T d w W c z x v g".split(" ");
const VOWELS = "k o i O j p u P h hk ho hl y n nj np nl b m ml l".split(" ");
const CODAS = [
  "",
  ..."r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g".split(
    " ",
  ),
];
/** macOS의 글자 자판 키 번호. */
const LETTER_CODES = {
  a: 0,
  s: 1,
  d: 2,
  f: 3,
  h: 4,
  g: 5,
  z: 6,
  x: 7,
  c: 8,
  v: 9,
  b: 11,
  q: 12,
  w: 13,
  e: 14,
  r: 15,
  y: 16,
  t: 17,
  o: 31,
  u: 32,
  i: 34,
  p: 35,
  l: 37,
  j: 38,
  k: 40,
  n: 45,
  m: 46,
  " ": 49,
};

/** 한글을 두벌식으로 칠 때 누르는 키들. */
function koreanKeys(text) {
  return [...text].flatMap((letter) => {
    const index = letter.charCodeAt(0) - 0xac00;
    if (index < 0 || index >= 11172) return [letter];
    return [
      ...ONSETS[Math.floor(index / 588)],
      ...VOWELS[Math.floor(index / 28) % 21],
      ...CODAS[index % 28],
    ];
  });
}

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
    // 한글을 조합하는 중에는 누르기가 입력기를 거쳐 늦게 온다. 바로 떼면 순서가 뒤집힌다.
    await pause();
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
    /** 두 손가락으로 민다. 값은 px이고, 내용이 따라가는 방향이 양수다. */
    scroll: async ({ x, y }, { dx = 0, dy = 0 }) => {
      await send({ type: "scroll", x, y, dx, dy });
      await pause();
    },
    /** 두 손가락을 벌리거나(양수) 오므린다(음수). 0.1이면 10%다. */
    pinch: async ({ x, y }, amounts) => {
      await send({ type: "pinch", x, y, amounts });
      await pause();
    },
    snapshot: (path) => send({ type: "snapshot", path }),
    resize: (width, height) => send({ type: "resize", width, height }),
    closeWindow: () => send({ type: "closeWindow" }),
    /** 앱이 꺼지면 끝난다. */
    exited,
    press: (key, modifiers = []) => {
      const [keyCode, characters] = KEYS[key] ?? [LETTER_CODES[key], key];
      return send({ type: "key", keyCode, characters, modifiers });
    },
    /** 초점이 있는 입력칸에 글자를 친다. 한글 조합은 거치지 않는다. */
    type: async (text) => {
      for (const characters of text) {
        await send({ type: "key", keyCode: 0, characters, modifiers: [] });
      }
    },
    /** 키 번호로 누른다. 켜 둔 입력기를 거친다. */
    pressRaw: (key, modifiers = []) =>
      send({
        type: "rawKey",
        keyCode: KEYS[key]?.[0] ?? LETTER_CODES[key],
        modifiers,
      }),
    /**
     * macOS의 두벌식 입력기로 한글을 친다. 앱이 맨 앞으로 오고, 치는 동안 이 Mac의 입력기가
     * 바뀐다. `body`가 끝나면 쓰던 입력기로 되돌린다.
     */
    withKorean: async (body) => {
      const before = await send({ type: "inputSource", id: KOREAN });
      try {
        await body(async (text) => {
          for (const key of koreanKeys(text)) {
            const letter = key.toLowerCase();
            await send({
              type: "rawKey",
              keyCode: LETTER_CODES[letter],
              modifiers: letter === key ? [] : ["shift"],
            });
            await pause();
          }
        });
      } finally {
        await send({ type: "inputSource", id: before });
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
