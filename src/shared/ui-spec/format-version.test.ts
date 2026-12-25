import { describe, expect, test } from "vitest";
import { parseWithMigrations } from "./format/parse.ts";
import { parseDocument, serializeDocument } from "./index.ts";
import { container, page, ref, text } from "./test-fixtures.ts";

const role = {
  formatVersion: 2,
  id: "abc",
  name: "관리자",
  accountName: "admin",
};

describe("형식 버전", () => {
  test("낮은 버전의 파일을 새 형식으로 읽는다", () => {
    const old = { formatVersion: 1, id: "abc", title: "관리자" };
    const table = {
      1: ({ title, ...rest }: Record<string, unknown>) => ({
        ...rest,
        name: title,
        accountName: "admin",
      }),
    };

    const parsed = parseWithMigrations("role", JSON.stringify(old), table);

    expect(parsed).toEqual({ ok: true, document: role });
  });

  test("앱보다 높은 버전은 newerFormat으로 구분한다", () => {
    const newer = JSON.stringify({ ...role, formatVersion: 3 });

    expect(parseDocument("role", newer)).toMatchObject({
      ok: false,
      reason: "newerFormat",
    });
  });

  test("모르는 키는 위치와 한국어 이유를 알린다", () => {
    const parsed = parseDocument(
      "role",
      JSON.stringify({ ...role, password: "x" }),
    );

    expect(parsed).toMatchObject({ ok: false, reason: "invalidDocument" });
    expect(!parsed.ok && parsed.issues[0].message).toMatch(/[가-힣]/);
  });

  test("키 순서가 달라도 언제나 같은 글자로 적는다", () => {
    const shuffled = {
      accountName: "admin",
      name: "관리자",
      id: "abc",
      formatVersion: 2,
    } as const;

    expect(serializeDocument(shuffled)).toBe(
      '{\n  "formatVersion": 2,\n  "id": "abc",\n  "name": "관리자",\n  "accountName": "admin"\n}\n',
    );
  });

  test("요소 키가 속성 이름과 같아도 넣은 순서와 상관없이 같은 글자다", () => {
    const home = page("home", {
      root: container("overrides", "elements"),
      overrides: ref("card"),
      elements: text("글자"),
    });
    home.elementNames = { overrides: "자리", elements: "이름" };
    const reordered = {
      ...home,
      elementNames: { elements: "이름", overrides: "자리" },
    };

    const written = serializeDocument(home);

    expect(serializeDocument(reordered)).toBe(written);
    expect(parseDocument("page", written)).toEqual({
      ok: true,
      document: home,
    });
  });
});
