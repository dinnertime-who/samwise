import { expect, test } from "vitest";
import { readAddress, shortAddress } from "./address-text.ts";

test("짧은 주소는 다시 읽어도 같은 주소일 때만 프로토콜을 뗀다", () => {
  expect(shortAddress("http://localhost:3000")).toBe("localhost:3000");
  expect(shortAddress("https://a.example/admin")).toBe("a.example/admin");
  expect(shortAddress("http://a.example")).toBe("http://a.example");
});

test("빈 칸은 주소를 지우고, 못 쓰는 주소는 이유를 돌려준다", () => {
  expect(readAddress("  ")).toEqual({ url: undefined });
  expect(readAddress("localhost:3000/")).toEqual({
    url: "http://localhost:3000",
  });
  expect(readAddress("a.example?x=1")).toHaveProperty("error");
  expect(readAddress("ftp://a.example")).toHaveProperty("error");
});
