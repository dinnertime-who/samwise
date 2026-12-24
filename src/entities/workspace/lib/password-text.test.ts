import { describe, expect, test } from "vitest";
import { passwordText } from "./password-text.ts";

const registered = {
  state: "registered",
  origin: "http://localhost:3000",
} as const;

describe("비밀번호 상태의 글", () => {
  test("같은 출처면 경로가 달라도 등록됨이다", () => {
    expect(passwordText(registered, "http://localhost:3000/admin").tone).toBe(
      "ok",
    );
  });

  test("프로토콜만 달라도 두 주소가 다르게 보인다", () => {
    const text = passwordText(registered, "https://localhost:3000/");

    expect(text.summary).toBe("다른 주소에 등록됨");
    expect(text.details[0]).toBe("등록한 출처: localhost:3000");
    expect(text.details[1]).toContain("https://localhost:3000에는");
  });

  test("보안 저장소를 열 수 없으면 이유와 허용 방법을 적는다", () => {
    const text = passwordText(
      { state: "unavailable", reason: "denied", message: "거절" },
      null,
    );

    expect(text.summary).toBe("보안 저장소 접근이 거절되었습니다");
    expect(text.details).toContain("다시 시도해 접근을 허용해 주세요");
  });
});
