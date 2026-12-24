import { expect, test } from "vitest";
import {
  doc,
  drain,
  hashOf,
  REF,
  type Request,
  setup,
  textOf,
} from "./test-fixtures.ts";

const RUNS = 1500;
const STEPS = 120;

/** mulberry32. 시드가 같으면 순서가 같다. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * below) | 0;
  };
}

const coverage = {
  conflicts: 0,
  keptMine: 0,
  savedAgain: 0,
  loadedOutside: 0,
  silentlyClosed: 0,
  discarded: 0,
  writes: 0,
};

/** 밖에서 쓴 내용을 사용자가 보기 전에 덮어쓰는지 지켜본다. */
function createWorld(seed: number) {
  const t = setup();
  const pick = random(seed);
  const violations: string[] = [];
  /** 밖에서 쓴 글자. 값은 그 안의 이름(깨진 파일은 null). */
  const outside = new Map<string, string | null>();
  /** 화면이 불러왔거나 사용자가 덮어쓰기로 한 밖의 해시. */
  const accepted = new Set<string>();
  let serial = 0;
  let unnotified = false;
  let removed = false;
  /** 다시 저장을 골라, 다음에 쓸 때까지 없는 파일을 만들 수 있다. */
  let mayCreate = false;
  let userClosing = false;
  let previous = t.editor.getState();

  t.disk.onAppWrite = () => {
    coverage.writes += 1;
    const current = t.disk.text();
    if (current === undefined) {
      if (removed && !mayCreate) {
        violations.push("지워진 파일을 고르기 전에 되살림");
      }
    } else if (outside.has(current) && !accepted.has(hashOf(current))) {
      violations.push(`밖의 내용을 덮어씀: ${current.slice(0, 60)}`);
    }
    removed = false;
    mayCreate = false;
  };

  function watchOpen(name: string): void {
    for (const [text, outsideName] of outside) {
      if (outsideName === name) accepted.add(hashOf(text));
    }
  }

  t.editor.subscribe(() => {
    const state = t.editor.getState();
    if (state.phase === "editing") {
      watchOpen(state.draft.document.name);
      if (state.save.type === "conflict") coverage.conflicts += 1;
    } else if (previous.phase === "editing" && !userClosing) {
      coverage.silentlyClosed += 1;
      if (previous.draft.text !== previous.base.text) {
        violations.push("고친 내용이 있는 문서가 저절로 닫힘");
      }
    }
    previous = state;
  });

  function writeOutside(): void {
    serial += 1;
    const kind = pick(6);
    const name = `밖 ${serial}`;
    let text = textOf(name);
    if (kind === 0) text = `{ 깨짐 ${serial}`;
    if (kind === 1) text = `{ "formatVersion": 1, "id": "a", "x": ${serial} }`;
    outside.set(text, kind > 1 ? name : null);
    t.disk.put(text);
    removed = false;
    unnotified = true;
  }

  function removeOutside(): void {
    if (t.disk.text() === undefined) return;
    t.disk.remove();
    removed = true;
    unnotified = true;
  }

  function notify(): void {
    t.notify();
    unnotified = false;
  }

  function reopen(): void {
    const text = t.disk.text();
    const name = text === undefined ? null : outside.get(text);
    if (text !== undefined && name === null) return;
    if (t.editor.getState().phase === "editing") return;
    // 파일이 없으면 새 문서를 만들어 둔다.
    const next = name ?? (text ? JSON.parse(text).name : `새 ${serial}`);
    removed = false;
    // 버린 '다시 저장'은 취소할 수 없어, 닿기 전까지는 만들 수 있다.
    mayCreate &&= t.io.requests.some(
      (r) => r.expectedHash === null && !r.committed,
    );
    t.disk.put(text ?? textOf(next));
    const hash = hashOf(t.disk.text() as string);
    t.editor.open({ ref: REF, hash, modifiedAt: 0, document: doc(next) });
  }

  function discard(): void {
    if (t.editor.getState().phase !== "editing") return;
    coverage.discarded += 1;
    userClosing = true;
    t.editor.discardAndClose();
    userClosing = false;
  }

  function choose(): void {
    const state = t.editor.getState();
    if (state.phase !== "editing" || state.save.type !== "conflict") return;
    const { outside: seen } = state.save;
    if (seen.kind === "deleted") {
      if (pick(3) === 0) {
        userClosing = true;
        t.editor.resolve("close");
        userClosing = false;
        return;
      }
      mayCreate = true;
      coverage.savedAgain += 1;
      t.editor.resolve("saveAgain");
    } else if (pick(2) === 0 && seen.kind === "changed") {
      coverage.loadedOutside += 1;
      t.editor.resolve("loadOutside");
    } else if (seen.hash !== null) {
      accepted.add(seen.hash);
      coverage.keptMine += 1;
      t.editor.resolve("keepMine");
    }
  }

  function request(match: (request: Request) => boolean): Request | undefined {
    const found = t.io.requests.filter(match);
    return found[pick(found.length)];
  }

  function edit(): void {
    serial += 1;
    t.editor.edit(doc(`고침 ${serial}`), {
      coalesceKey: pick(2) === 0 ? "name" : undefined,
    });
  }

  const actions: [number, () => void][] = [
    [8, edit],
    [3, () => t.editor.undo()],
    [2, () => t.editor.redo()],
    [1, () => t.editor.endCoalescing()],
    [6, () => t.clock.advance(250)],
    [8, () => request((r) => !r.committed)?.commit()],
    [10, () => request(() => true)?.respond()],
    [
      2,
      () =>
        request((r) => r.kind === "save" && !r.committed)?.fail({
          code: "writeFailed",
          message: "실패",
        }),
    ],
    [3, writeOutside],
    [1, removeOutside],
    [4, notify],
    [5, choose],
    [1, () => t.editor.retry()],
    [1, () => void t.editor.leave()],
    [2, reopen],
    [3, discard],
  ];
  const weighted = actions.flatMap(([weight, action]) =>
    Array<() => void>(weight).fill(action),
  );

  return {
    t,
    violations,
    reopen,
    act: () => weighted[pick(weighted.length)](),
    /** 남은 알림, 입출력, 타이머를 모두 끝낸다. */
    async finish() {
      if (unnotified) notify();
      for (let round = 0; round < 20; round += 1) {
        await t.settle();
        t.clock.advance(500);
      }
    },
  };
}

async function run(seed: number): Promise<string[]> {
  const world = createWorld(seed);
  const { t, violations } = world;
  world.reopen();
  for (let step = 0; step < STEPS; step += 1) {
    world.act();
    await drain();
  }
  await world.finish();
  const state = t.editor.getState();
  if (t.io.requests.length > 0 || !t.clock.idle) {
    violations.push("끝나지 않음");
  }
  if (state.phase === "editing") {
    const { type } = state.save;
    if (type === "saved" && t.disk.text() !== state.draft.text) {
      violations.push("저장됨인데 디스크와 화면이 다름");
    }
    if (!["saved", "conflict", "failed"].includes(type)) {
      violations.push(`멈춘 상태: ${type}`);
    }
  }
  return violations.map((violation) => `seed ${seed}: ${violation}`);
}

test("어떤 순서로 섞어도 밖의 내용을 몰래 덮어쓰지 않고, 디스크와 맞거나 겹침·실패로 남는다", async () => {
  const violations: string[] = [];
  for (let seed = 1; seed <= RUNS; seed += 1) {
    violations.push(...(await run(seed)));
  }
  expect(violations).toEqual([]);
  // 섞은 순서가 확인하려는 길을 실제로 지났다.
  for (const [path, count] of Object.entries(coverage)) {
    expect(count, path).toBeGreaterThan(50);
  }
}, 60_000);
