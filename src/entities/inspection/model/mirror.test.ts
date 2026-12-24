import { describe, expect, it } from "vitest";
import { mirrorOf } from "./mirror.ts";

describe("Rust의 상태 비추기", () => {
  it("요청한 뒤에 이벤트가 왔으면 늦게 온 답을 담지 않는다", async () => {
    const written: string[] = [];
    const mirror = mirrorOf<string>((value) => written.push(value));
    let answer = (_: string) => {};
    const read = mirror.read(
      () => new Promise((resolve) => (answer = resolve)),
    );
    mirror.receive("running");
    answer("idle");
    await read;
    expect(written).toEqual(["running"]);
    await mirror.read(async () => "finished");
    expect(written).toEqual(["running", "finished"]);
  });
});
