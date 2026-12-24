import { compareNames } from "../../lib/names.ts";
import { DEFAULT_VIEWPORT } from "../create/documents.ts";
import type { Id, Viewport } from "../format/primitives.ts";
import type { ProjectContents } from "../library/workspace.ts";

/**
 * 페이지를 지나는 시나리오의 화면 크기. 겹치는 크기는 한 번만 담고 시나리오 이름순이다.
 * 지나는 시나리오가 없으면 기본 크기 하나다.
 */
export function pageViewports(
  project: Pick<ProjectContents, "scenarios">,
  pageId: Id,
): Viewport[] {
  const passing = project.scenarios
    .filter((scenario) => scenario.steps.some((step) => step.pageId === pageId))
    .sort((a, b) => compareNames(a.name, b.name) || compareNames(a.id, b.id));
  const sizes = new Map(
    passing.map(({ viewport }) => [
      `${viewport.width}x${viewport.height}`,
      viewport,
    ]),
  );
  return sizes.size > 0 ? [...sizes.values()] : [DEFAULT_VIEWPORT];
}
