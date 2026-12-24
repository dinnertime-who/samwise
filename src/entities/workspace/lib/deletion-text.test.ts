import { describe, expect, test } from "vitest";
import { deletionLines } from "./deletion-text.ts";

const none = {
  passwords: 0,
  passwordsUnknown: false,
  approvals: 0,
  results: 0,
};

describe("함께 지울 것의 글", () => {
  test("있는 것만 적고 다른 폴더의 기록을 알린다", () => {
    expect(deletionLines({ ...none, approvals: 2, results: 3 })).toEqual([
      "이 기기에서 확인 기록, 검수 결과 3개도 지웁니다.",
      "같은 워크스페이스가 다른 폴더에도 있으면 그쪽에서 쓰던 기록도 지워집니다.",
    ]);
  });

  test("지울 것이 없으면 다른 폴더의 안내가 없다", () => {
    expect(deletionLines(none)).toEqual([
      "이 기기에서 함께 지울 것은 없습니다.",
    ]);
  });

  test("비밀번호가 있는지 모르면 알린다", () => {
    expect(deletionLines({ ...none, passwordsUnknown: true })).toHaveLength(2);
  });
});
