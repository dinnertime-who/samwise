import { describe, expect, test } from "vitest";
import type { Editor } from "./index.ts";
import {
  drain,
  hashOf,
  OTHER_REF,
  REF,
  setup,
  textOf,
} from "./test-fixtures.ts";

const BROKEN = "{ 깨진 파일";
const INVALID = `{ "formatVersion": 1, "id": "a" }`;
const NEWER = `{ "formatVersion": 3, "id": "a" }`;

function outsideOf(editor: Editor) {
  const state = editor.getState();
  return state.phase === "editing" && state.save.type === "conflict"
    ? state.save.outside
    : null;
}

/** "내 것"으로 고친 문서가 "밖"과 겹친 상태. */
async function conflicted(outside: string | null = textOf("밖")) {
  const t = setup();
  t.open();
  t.type("내 것");
  if (outside === null) t.disk.remove();
  else t.disk.put(outside);
  t.notify();
  await t.settle();
  return t;
}

describe("고치지 않은 문서", () => {
  test("밖의 내용으로 조용히 바뀌고 기록이 지워진다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    await t.autosave();
    t.disk.put(textOf("밖"));
    t.notify();
    await t.settle();
    expect(t.name()).toBe("밖");
    expect(t.status()).toBe("saved");
    t.editor.undo();
    expect(t.name()).toBe("밖");
  });

  test.each([
    ["지워지면", null, { reason: "deleted" }],
    ["JSON이 깨지면", BROKEN, { outside: { reason: "invalidJson" } }],
    ["형식에 맞지 않으면", INVALID, { outside: { reason: "invalidDocument" } }],
  ])("밖에서 %s 닫고 이유를 남긴다", async (_, text, notice) => {
    const t = setup();
    t.open();
    if (text === null) t.disk.remove();
    else t.disk.put(text);
    t.notify();
    await t.settle();
    expect(t.editor.getState()).toMatchObject({
      phase: "closed",
      notice: { ref: REF, ...notice },
    });
  });

  test("열지 못하게 된 파일은 needsReload로만 와도 알아챈다", async () => {
    const t = setup();
    t.open();
    t.disk.put(BROKEN);
    t.notify(OTHER_REF);
    expect(t.io.requests).toEqual([]);
    t.editor.notifyOutside({
      changed: [],
      removed: [],
      needsReload: true,
      workspaceMissing: false,
      fontsChanged: false,
    });
    await t.settle();
    expect(t.status()).toBe("closed");
  });
});

describe("겹침", () => {
  test("고친 문서는 자동 저장을 멈추고, 겹친 채로 고치고 되돌릴 수 있다", async () => {
    const t = await conflicted();
    expect(outsideOf(t.editor)).toMatchObject({
      kind: "changed",
      snapshot: { text: textOf("밖") },
    });
    t.type("더 고침");
    t.editor.undo();
    expect(t.name()).toBe("내 것");
    t.editor.undo();
    await t.autosave();
    expect(t.status()).toBe("conflict");
    expect(t.io.saves).toEqual([]);
    expect(t.disk.text()).toBe(textOf("밖"));
    expect(await t.editor.leave()).toEqual({ ok: false, reason: "conflict" });
  });

  test("저장이 fileChanged로 거절되면 실패가 아니라 겹침이다", async () => {
    const t = setup();
    t.open();
    t.type("내 것");
    t.disk.put(textOf("밖"));
    await t.autosave();
    expect(outsideOf(t.editor)).toMatchObject({ kind: "changed" });
  });

  test("저장이 fileMissing으로 거절되면 지워진 것으로 겹친다", async () => {
    const t = setup();
    t.open();
    t.type("내 것");
    t.disk.remove();
    await t.autosave();
    expect(outsideOf(t.editor)).toEqual({ kind: "deleted" });
  });

  test("읽어 온 내용이 마지막으로 저장한 것과 같으면 겹침이 아니다", async () => {
    const t = setup();
    t.open();
    t.type("내 것");
    // 들여쓰기만 다른 같은 내용.
    const reformatted = JSON.stringify(JSON.parse(textOf("처음")));
    t.disk.put(reformatted);
    await t.autosave();
    expect(t.status()).toBe("waiting");
    await t.autosave();
    expect(t.disk.text()).toBe(textOf("내 것"));
    expect(t.status()).toBe("saved");
  });

  test("저장하는 도중에 온 알림은 저장이 끝난 뒤 확인한다", async () => {
    const t = setup();
    t.open();
    t.type("내 것");
    t.clock.advance(500);
    // 디스크에는 썼지만 답이 오기 전에 밖에서 바꾼다.
    t.io.requests[0].commit();
    t.disk.put(textOf("밖"));
    t.notify();
    await t.settle();
    // 내 것은 저장됐으므로 고치지 않은 문서다.
    expect(t.name()).toBe("밖");
    expect(t.status()).toBe("saved");
    expect(t.disk.text()).toBe(textOf("밖"));
  });

  test("겹친 동안 밖에서 또 바뀌면 고를 내용도 바뀐다", async () => {
    const t = await conflicted();
    t.disk.put(textOf("또"));
    t.notify();
    await t.settle();
    expect(outsideOf(t.editor)).toMatchObject({
      snapshot: { text: textOf("또") },
    });
  });

  test("깨진 파일이 고쳐지면 다시 고를 수 있다", async () => {
    const t = await conflicted(BROKEN);
    expect(outsideOf(t.editor)).toMatchObject({ kind: "broken" });
    t.editor.resolve("loadOutside");
    expect(t.name()).toBe("내 것");
    t.disk.put(textOf("고친 밖"));
    t.notify();
    await t.settle();
    t.editor.resolve("loadOutside");
    expect(t.name()).toBe("고친 밖");
    expect(t.status()).toBe("saved");
  });

  test("밖의 내용을 불러오면 기록이 지워진다", async () => {
    const t = await conflicted();
    t.editor.resolve("loadOutside");
    t.editor.undo();
    expect(t.name()).toBe("밖");
    expect(await t.editor.leave()).toEqual({ ok: true });
    expect(t.io.saves).toEqual([]);
  });

  test("내 내용으로 저장은 겹침을 알릴 때 본 해시를 쓴다", async () => {
    const t = await conflicted();
    t.editor.resolve("keepMine");
    await t.settle();
    expect(t.io.saves).toEqual([
      { text: textOf("내 것"), expectedHash: hashOf(textOf("밖")) },
    ]);
    expect(t.status()).toBe("saved");
    t.editor.undo();
    expect(t.name()).toBe("처음");
  });

  test("고르는 사이에 또 바뀌었으면 다시 겹친다", async () => {
    const t = await conflicted();
    t.disk.put(textOf("또"));
    t.editor.resolve("keepMine");
    await t.settle();
    expect(t.disk.text()).toBe(textOf("또"));
    expect(outsideOf(t.editor)).toMatchObject({
      snapshot: { text: textOf("또") },
    });
  });

  test("내 내용으로 저장하다 실패해도 다시 시도하면 다시 묻지 않는다", async () => {
    const t = await conflicted();
    t.editor.resolve("keepMine");
    t.io.requests[0].fail({ code: "writeFailed", message: "실패" });
    await drain();
    expect(t.status()).toBe("failed");
    // 디스크에는 밖의 내용이 있으므로 처음 내용으로 되돌려도 저장됨이 아니다.
    t.editor.undo();
    expect(t.status()).toBe("waiting");
    t.editor.redo();
    await t.autosave();
    expect(t.disk.text()).toBe(textOf("내 것"));
  });

  test.each([
    ["읽을 수 없는", BROKEN],
    ["형식에 맞지 않는", INVALID],
  ])("%s 파일도 내 내용으로 저장할 수 있다", async (_, text) => {
    const t = await conflicted(text);
    expect(t.disk.text()).toBe(text);
    t.editor.resolve("keepMine");
    await t.settle();
    expect(t.disk.text()).toBe(textOf("내 것"));
  });

  test("새 형식의 파일은 덮어쓸 수 없다", async () => {
    const t = await conflicted(NEWER);
    t.editor.resolve("keepMine");
    await t.settle();
    expect(outsideOf(t.editor)).toMatchObject({
      reason: "newerFormat",
      hash: null,
    });
    expect(t.disk.text()).toBe(NEWER);
  });
});

describe("지워진 파일", () => {
  test("다시 저장하면 새 파일로 쓴다", async () => {
    const t = await conflicted(null);
    t.editor.resolve("saveAgain");
    await t.settle();
    expect(t.io.saves).toEqual([{ text: textOf("내 것"), expectedHash: null }]);
    expect(t.status()).toBe("saved");
  });

  test("다시 저장하려는데 파일이 돌아와 있으면 겹친다", async () => {
    const t = await conflicted(null);
    t.disk.put(textOf("밖"));
    t.editor.resolve("saveAgain");
    await t.settle();
    expect(t.disk.text()).toBe(textOf("밖"));
    expect(outsideOf(t.editor)).toMatchObject({ kind: "changed" });
  });

  test("폴더가 돌아오면 다시 시도로 이어서 저장한다", async () => {
    const t = await conflicted(null);
    t.disk.put(textOf("처음"));
    t.editor.retry();
    await t.settle();
    expect(t.disk.text()).toBe(textOf("내 것"));
    expect(t.status()).toBe("saved");
  });

  test("닫기를 고르면 파일을 만들지 않고 닫는다", async () => {
    const t = await conflicted(null);
    t.editor.resolve("close");
    await t.settle();
    expect(t.status()).toBe("closed");
    expect(t.disk.text()).toBeUndefined();
  });
});

test("읽는 중에 떠나면 판단이 끝날 때까지 기다린다", async () => {
  const t = setup();
  t.open();
  t.type("내 것");
  t.disk.put(textOf("밖"));
  t.notify();
  const leaving = t.editor.leave();
  await t.settle();
  expect(await leaving).toEqual({ ok: false, reason: "conflict" });
});
