/* 비밀번호가 확인받은 곳 밖으로 나가거나 결과에 남지 않는다. */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Box } from "../../src/shared/inspection/index.ts";
import {
  colorsIn,
  differences,
  expectNoPassword,
  inspect,
  masked,
  WRONG,
} from "./run-support.ts";
import {
  DEFAULT_PASSWORD,
  type SiteOptions,
  startSite,
} from "./site/server.ts";

describe("비밀번호", () => {
  it.each<[string, keyof SiteOptions]>([
    ["시작 페이지가 다른 출처로 보낼 때", "redirectLoginTo"],
    ["입력하던 중에 다른 출처로 옮길 때", "moveOnInputTo"],
  ])("%s 넣지 않고 멈춘다", async (_, option) => {
    // 다른 포트는 확인받지 않은 출처다.
    const other = await startSite();
    try {
      const { result, outputDir, progress, received } = await inspect({
        site: { [option]: `${other.url}/login?from=site` },
      });
      expect(result.failure?.reason).toEqual({
        kind: "otherOrigin",
        url: `${other.url}/login`,
      });
      expect(other.received).toEqual([]);
      expect(received).toEqual([]);
      await expectNoPassword({ outputDir, progress }, DEFAULT_PASSWORD);
    } finally {
      await other.close();
    }
  });

  it("비밀번호 종류가 아닌 입력창에는 넣지 않는다", async () => {
    const { result } = await inspect({
      edit: (d) => {
        d["scenarios/login"].connections[0].actions[0].value.type =
          "accountPassword";
      },
    });
    expect(result.failure?.reason).toEqual({
      kind: "notPasswordInput",
      path: "email",
    });
  });

  it("보기를 눌러 새로 만든 입력창과 설계의 종류가 글자인 입력창에서도 남기지 않는다", async () => {
    const run = await inspect({
      scenarioId: "wrongpassword",
      password: WRONG,
    });
    const [first, second] = run.result.pages;
    expect(run.result.failure).toBeNull();
    expect(differences(run.result)).toEqual([]);
    expect(run.received).toEqual([WRONG]);
    const field = second?.screen?.actual.values.password;
    expect(field?.text).toMatchObject({ entered: true });
    expect(field?.text).not.toHaveProperty("content");
    await expectNoPassword(run, WRONG);
    const image = join(run.outputDir, "2-actual.png");
    expect(await colorsIn(image, field?.box as Box)).toEqual(masked);
    // 가리지 않은 입력창은 그대로 보인다.
    const email = second?.screen?.actual.values.email?.box as Box;
    expect(await colorsIn(image, email)).not.toEqual(masked);
    expect(first?.screen?.actual.image).toBe("1-actual.png");
  });

  it("멈춘 순간의 화면에서도 가린다", async () => {
    const run = await inspect({
      scenarioId: "wrongpassword",
      password: WRONG,
      site: { brokenButton: true },
    });
    expect(run.result.failure?.reason.kind).toBe("expectationFailed");
    await expectNoPassword(run, WRONG);
    const field = run.result.pages[0]?.screen?.actual.values.password?.box;
    const image = join(run.outputDir, "stopped.png");
    expect(await colorsIn(image, field as Box)).toEqual(masked);
  });
});
