import { describe, expect, test } from "vitest";
import type { Loaded } from "./index.ts";
import { HISTORY_LIMIT } from "./index.ts";
import {
  doc,
  drain,
  hashOf,
  OTHER_REF,
  REF,
  setup,
  textOf,
} from "./test-fixtures.ts";

const writeFailed = { code: "writeFailed", message: "디스크가 가득 참" };

describe("자동 저장", () => {
  test("입력이 멈추고 0.5초 뒤에 마지막 내용을 한 번 저장한다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.clock.advance(400);
    t.type("나");
    t.clock.advance(400);
    expect(t.io.saves).toEqual([]);
    expect(t.status()).toBe("waiting");
    t.clock.advance(100);
    expect(t.status()).toBe("saving");
    await t.settle();
    expect(t.status()).toBe("saved");
    expect(t.disk.text()).toBe(textOf("나"));
    expect(t.io.saves).toHaveLength(1);
  });

  test("저장하는 동안 더 고치면 새 해시로 한 번 더 저장한다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.clock.advance(500);
    t.type("나");
    t.clock.advance(500);
    expect(t.io.saves).toHaveLength(1);
    await t.settle();
    await t.autosave();
    expect(t.io.saves[1]).toEqual({
      text: textOf("나"),
      expectedHash: hashOf(textOf("가")),
    });
    expect(t.status()).toBe("saved");
  });

  test("저장하는 동안 되돌리면 되돌린 내용을 다시 저장한다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.clock.advance(500);
    t.editor.undo();
    await t.settle();
    expect(t.status()).toBe("waiting");
    await t.autosave();
    expect(t.disk.text()).toBe(textOf("처음"));
    expect(t.status()).toBe("saved");
  });

  test("되돌려 저장된 내용과 같아지면 저장하지 않고 저장됨이 된다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.editor.undo();
    expect(t.status()).toBe("saved");
    await t.autosave();
    expect(t.io.saves).toEqual([]);
    t.editor.redo();
    expect(t.status()).toBe("waiting");
  });

  test("저장하지 못해도 내용이 남고, 다시 시도하면 저장된다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.clock.advance(500);
    t.io.requests[0].fail(writeFailed);
    await drain();
    expect(t.editor.getState()).toMatchObject({
      save: { type: "failed", error: writeFailed },
    });
    expect(t.name()).toBe("가");
    t.editor.retry();
    await t.settle();
    expect(t.disk.text()).toBe(textOf("가"));
    expect(t.status()).toBe("saved");
  });

  test("AppError가 아닌 거절도 저장 실패가 된다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    t.clock.advance(500);
    t.io.requests[0].fail("invalid args");
    await drain();
    expect(t.editor.getState()).toMatchObject({
      save: { type: "failed", error: { message: "invalid args" } },
    });
  });

  test("저장이 끝나면 저장된 내용을 알리고, 문서를 떠난 뒤에 끝나도 알린다", async () => {
    const t = setup();
    const saved: Loaded[] = [];
    t.editor.subscribeSaved((loaded) => saved.push(loaded));
    t.open();
    t.type("가");
    t.clock.advance(500);
    t.editor.discardAndClose();
    t.open("다른 문서", OTHER_REF);
    await t.settle();
    expect(saved).toEqual([
      {
        ref: REF,
        hash: hashOf(textOf("가")),
        modifiedAt: 1,
        document: doc("가"),
      },
    ]);
    // 앞 문서의 늦은 결과는 새 문서에 섞이지 않는다.
    expect(t.editor.getState()).toMatchObject({
      ref: OTHER_REF,
      base: { hash: hashOf(textOf("다른 문서", "b")) },
      save: { type: "saved" },
    });
  });

  test("버린 저장이 같은 문서를 다시 연 뒤에 디스크에 닿으면 다시 읽는다", async () => {
    const t = setup();
    t.open();
    t.type("버린 것");
    t.clock.advance(500);
    t.editor.discardAndClose();
    // 저장이 닿기 전의 내용으로 다시 연다.
    const hash = hashOf(textOf("처음"));
    t.editor.open({ ref: REF, hash, modifiedAt: 0, document: doc("처음") });
    await t.settle();
    expect(t.disk.text()).toBe(textOf("버린 것"));
    expect(t.name()).toBe("버린 것");
    expect(t.status()).toBe("saved");
  });

  test("형식에 맞지 않거나 다른 id의 문서는 받지 않는다", () => {
    const t = setup();
    t.open();
    expect(() => t.editor.edit({ ...doc("가"), id: "../" })).toThrow();
    expect(() => t.editor.edit(doc("남의 것", "b"))).toThrow();
    expect(t.name()).toBe("처음");
  });
});

describe("되돌리기", () => {
  test("같은 내용은 단계를 만들지 않는다", () => {
    const t = setup();
    t.open();
    t.type("가");
    t.type("가");
    t.editor.undo();
    expect(t.name()).toBe("처음");
  });

  test("한 칸에 이어 친 글자는 한 단계이고, 칸을 벗어나면 끝난다", () => {
    const t = setup();
    t.open();
    t.type("ㅎ", "name");
    t.type("한", "name");
    t.editor.endCoalescing();
    t.type("한글", "name");
    t.editor.undo();
    expect(t.name()).toBe("한");
    t.editor.undo();
    expect(t.name()).toBe("처음");
    t.editor.redo();
    expect(t.name()).toBe("한");
  });

  test("이어 치다 처음 내용으로 돌아오면 단계가 없다", () => {
    const t = setup();
    t.open();
    t.type("가");
    t.type("가나", "name");
    t.type("가", "name");
    t.editor.undo();
    expect(t.name()).toBe("처음");
  });

  test("새로 고치면 다시 하기가 없어진다", () => {
    const t = setup();
    t.open();
    t.type("가");
    t.editor.undo();
    t.type("나");
    t.editor.redo();
    expect(t.name()).toBe("나");
  });

  test("연 문서에만 적용하고, 다른 문서를 열면 기록이 지워진다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    await t.autosave();
    t.open("다른 문서", OTHER_REF);
    t.editor.undo();
    expect(t.name()).toBe("다른 문서");
    expect(t.disk.text()).toBe(textOf("가"));
  });

  test(`${HISTORY_LIMIT}단계까지만 남긴다`, () => {
    const t = setup();
    t.open();
    for (let step = 1; step <= HISTORY_LIMIT + 5; step += 1) {
      t.type(`${step}`);
    }
    for (let step = 0; step < HISTORY_LIMIT + 5; step += 1) t.editor.undo();
    expect(t.name()).toBe("5");
  });
});

describe("문서 떠나기", () => {
  test("기다리던 저장을 바로 하고 끝까지 기다린다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    let result: unknown;
    void t.editor.leave().then((value) => {
      result = value;
    });
    expect(t.status()).toBe("saving");
    t.type("나");
    t.io.requests[0].respond();
    await drain();
    expect(result).toBeUndefined();
    await t.settle();
    expect(result).toEqual({ ok: true });
    expect(t.disk.text()).toBe(textOf("나"));
  });

  test("저장하지 못하면 이유를 돌려주고, 다시 부르면 다시 저장해 본다", async () => {
    const t = setup();
    t.open();
    t.type("가");
    const first = t.editor.leave();
    t.io.requests[0].fail(writeFailed);
    expect(await first).toEqual({
      ok: false,
      reason: "failed",
      error: writeFailed,
    });
    const second = t.editor.leave();
    await t.settle();
    expect(await second).toEqual({ ok: true });
    expect(t.disk.text()).toBe(textOf("가"));
  });

  test("저장하지 않은 내용이 있으면 다른 문서를 열 수 없다", () => {
    const t = setup();
    t.open();
    t.type("가");
    expect(() => t.open("다른 문서", OTHER_REF)).toThrow();
    expect(t.name()).toBe("가");
    t.editor.discardAndClose();
    t.open("다른 문서", OTHER_REF);
    expect(t.name()).toBe("다른 문서");
  });
});
