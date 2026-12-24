/* 로그인 사이트를 처음부터 끝까지 검수한다. */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { differences, inspect, verdicts, WRONG } from "./run-support.ts";
import { DEFAULT_PASSWORD, startSite } from "./site/server.ts";
import type { Documents } from "./workspace-request.ts";

describe("전체 검수", () => {
  it("설계대로 만든 사이트는 통과하고, 결과와 이미지를 남긴다", async () => {
    const { result, outputDir, progress, received } = await inspect();
    expect(differences(result)).toEqual([]);
    expect(result.failure).toBeNull();
    expect(result).toMatchObject({
      outcome: "finished",
      verdict: "passed",
      formatVersion: 1,
    });
    expect(verdicts(result)).toEqual(["passed", "passed"]);
    expect(result.uncheckedCount).toBeGreaterThan(0);
    expect(result.pages.map((page) => page.expectations)).toEqual([
      [{ type: "path", path: "/login" }],
      [
        { type: "path", path: "/dashboard" },
        { type: "visible", target: { path: "title", name: "대시보드" } },
      ],
    ]);
    expect(received).toEqual([DEFAULT_PASSWORD]);
    expect((await readdir(outputDir)).sort()).toEqual([
      "1-actual.png",
      "1-design.png",
      "2-actual.png",
      "2-design.png",
      "result.json",
    ]);
    const written = await readFile(join(outputDir, "result.json"), "utf8");
    expect(JSON.parse(written)).toEqual(result);
    expect(progress.map((one) => one.phase)).toContain("acting");
  });

  it("버튼 높이가 다르면 화면 실패이고 끝까지 검수한다", async () => {
    const { result } = await inspect({ site: { buttonHeight: 41 } });
    expect(result.verdict).toBe("failed");
    expect(verdicts(result)).toEqual(["failed", "passed"]);
    expect(differences(result)).toContain("login submit.height 37 41");
  });

  it("버튼이 동작하지 않으면 연결선의 실패이고 다음 페이지는 확인 못 함이다", async () => {
    const { result } = await inspect({ site: { brokenButton: true } });
    expect(result.failure).toMatchObject({
      login: false,
      at: { type: "connection", connectionId: "c1" },
      reason: { kind: "pathNotReached" },
      screenshot: "stopped.png",
    });
    expect(result.failure?.url).toMatch(/\/login$/);
    expect(result.failure?.actions.map((action) => action.type)).toEqual([
      "fill",
      "fill",
      "click",
    ]);
    expect(verdicts(result)).toEqual(["passed", "unknown"]);
    // 확인 못 함인 페이지에는 맞은 기대 결과가 없다.
    expect(result.pages[1]?.expectations).toEqual([]);
    expect(result.verdict).toBe("failed");
  });

  it("마지막 행동 전에 이미 맞으면 연결선의 실패다", async () => {
    const { result } = await inspect({
      scenarioId: "wrongpassword",
      edit: (d) => {
        d["scenarios/wrongpassword"].steps[1].expectations = [];
      },
    });
    expect(result.failure?.reason).toEqual({ kind: "alreadySatisfied" });
  });

  it("로그인 준비를 마치고 로그인한 화면을 검수한다", async () => {
    const { result, progress } = await inspect({ scenarioId: "dashboard" });
    expect(differences(result)).toEqual([]);
    expect(result.verdict).toBe("passed");
    expect(progress.some((one) => one.login)).toBe(true);
  });

  it("로그인 준비가 실패하면 모든 페이지가 확인 못 함이다", async () => {
    const { result } = await inspect({
      scenarioId: "dashboard",
      password: WRONG,
    });
    expect(result.failure).toMatchObject({
      login: true,
      reason: { kind: "pathNotReached" },
    });
    expect(verdicts(result)).toEqual(["unknown"]);
    expect(result.verdict).toBe("failed");
  });

  it("페이지를 열지 못하면 시작 페이지의 실패다", async () => {
    const { result } = await inspect({
      edit: (d) => {
        d.project.inspectionUrl = "http://localhost:1";
      },
    });
    expect(result.failure).toMatchObject({
      at: { type: "page", stepId: "s1" },
      reason: { kind: "unreachable" },
      url: "http://localhost:1/login",
    });
    expect(verdicts(result)).toEqual(["failed", "unknown"]);
  });

  it.each(["tab", "dialog"] as const)(
    "버튼이 새 탭이나 확인 창을 열면 연결선의 실패다: %s",
    async (buttonOpens) => {
      const { result } = await inspect({ site: { buttonOpens } });
      expect(result.failure?.at.type).toBe("connection");
      expect(result.failure?.reason.kind).toBe(
        buttonOpens === "tab" ? "newTab" : "dialog",
      );
    },
  );
});

it("취소하면 기다림을 바로 멈추고 끝난 페이지까지의 결과를 남긴다", async () => {
  const canceled = new AbortController();
  let at = 0;
  const { result } = await inspect({
    site: { brokenButton: true },
    signal: canceled.signal,
    timings: { expectMs: 20_000, stableMs: 200 },
    onProgress: ({ phase, waitingFor }) => {
      if (phase === "expecting" && waitingFor?.includes("/dashboard")) {
        at = performance.now();
        canceled.abort();
      }
    },
  });
  expect(performance.now() - at).toBeLessThan(3000);
  expect(result).toMatchObject({
    outcome: "canceled",
    verdict: null,
    failure: null,
  });
  expect(verdicts(result)).toEqual(["passed", "unknown"]);
});

describe("글꼴", () => {
  const titleFont = (family: string) => (d: Documents) => {
    d["pages/login"].spec.elements.title.props.fontFamily = family;
  };

  it("파일이 없어도 기기에 있는 글꼴이면 검수한다", async () => {
    const { result } = await inspect({ edit: titleFont("Courier New") });
    expect(result.outcome).toBe("finished");
    // 그 글꼴로 그린 설계는 사이트의 제목과 높이가 다르다.
    expect(differences(result).join()).toContain("login title.height");
  });

  it("파일도 기기에도 없으면 사이트를 열지 않고 이름을 알린다", async () => {
    const site = await startSite();
    try {
      const run = inspect({
        edit: (d) => {
          titleFont("회사 글꼴")(d);
          d.project.inspectionUrl = site.url;
        },
      });
      await expect(run).rejects.toMatchObject({ families: ["회사 글꼴"] });
      expect(site.requests).toEqual([]);
    } finally {
      await site.close();
    }
  });
});
