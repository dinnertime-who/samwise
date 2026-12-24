/* 도착한 화면을 설계와 비교하고 두 화면을 찍는다. */
import { join } from "node:path";
import type { Page } from "playwright-core";
import type { ScreenResult } from "../../../src/shared/inspection/index.ts";
import type { FlowStep } from "../plan.ts";
import { inspectScreen, type Screen } from "../screen.ts";
import type { Session } from "./session.ts";
import { Stop } from "./stop.ts";

/** 주소가 바뀌어 읽던 화면이 사라진 것은 몇 번 다시 읽는다. */
async function readScreen(session: Session, step: FlowStep): Promise<Screen> {
  const { page, watch, design, secrets, timings } = session;
  for (let attempt = 0; ; attempt += 1) {
    const url = page.url();
    try {
      return await inspectScreen({
        actual: page,
        design,
        pageId: step.pageId,
        elements: step.elements,
        timeoutMs: timings.settleMs,
        stableMs: timings.stableMs,
        secrets,
        onReady: () =>
          session.reporter.report({
            stepId: step.stepId,
            login: false,
            phase: "comparing",
          }),
      });
    } catch (error) {
      watch.check();
      const moved =
        page.url() !== url || /context was destroyed/i.test(String(error));
      if (!moved) throw error;
      if (attempt === 2) throw new Stop({ kind: "pageChanged" });
    }
  }
}

export async function compareScreen(
  session: Session,
  step: FlowStep,
  index: number,
): Promise<ScreenResult> {
  session.reporter.report({
    stepId: step.stepId,
    login: false,
    phase: "settling",
    waitingFor: "글꼴과 이미지, 화면이 멈추기",
  });
  const screen = await readScreen(session, step);
  session.watch.check();
  const { secrets, timings, options } = session;
  const save = async (page: Page, name: string) => {
    const file = join(options.outputDir, name);
    const saved = await secrets.capture(page, file, timings.screenshotMs);
    return saved ? name : null;
  };
  return {
    elements: step.elements,
    failures: screen.failures,
    unchecked: screen.unchecked,
    actual: {
      image: await save(session.page, `${index + 1}-actual.png`),
      values: screen.actual,
    },
    design: {
      image: await save(session.design, `${index + 1}-design.png`),
      values: screen.design,
    },
  };
}
