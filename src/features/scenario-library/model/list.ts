import { shortAddress } from "../../../shared/lib/address-text.ts";
import { compareNames, matchesQuery } from "../../../shared/lib/names.ts";
import { pageName } from "../../../shared/lib/scenario-text.ts";
import {
  executionOrder,
  type Id,
  type ProjectContents,
  resolveInspectionUrl,
  type ScenarioDocument,
} from "../../../shared/ui-spec";

export interface ScenarioItem {
  id: Id;
  name: string;
  /** '관리자 권한, 페이지 3개' */
  summary: string;
}

export interface ScenarioGroup {
  id: string;
  title: string;
  items: ScenarioItem[];
}

function startPage(scenario: ScenarioDocument): Id | undefined {
  return scenario.steps.find((step) => step.id === scenario.startStepId)
    ?.pageId;
}

function summary(project: ProjectContents, scenario: ScenarioDocument): string {
  const role = project.roles.find((item) => item.id === scenario.roleId);
  let who = "권한 없음";
  if (role) who = `${role.name} 권한`;
  else if (scenario.roleId) who = "없는 권한";
  const pages = new Set(scenario.steps.map((step) => step.pageId)).size;
  return `${who}, 페이지 ${pages}개`;
}

/** 검색어에 맞는 시나리오를 시작 페이지별로 이름순으로 둔다. 시작이 없는 것은 끝이다. */
export function arrangeScenarios(
  project: ProjectContents,
  query: string,
): ScenarioGroup[] {
  const groups = new Map<Id | undefined, ScenarioItem[]>();
  for (const scenario of project.scenarios) {
    const name = scenario.name || "이름 없음";
    if (!matchesQuery(name, query)) continue;
    const start = startPage(scenario);
    const items = groups.get(start) ?? [];
    items.push({ id: scenario.id, name, summary: summary(project, scenario) });
    groups.set(start, items);
  }
  return [...groups]
    .map(([pageId, items]) => ({
      id: pageId ?? "none",
      title: pageId
        ? `${pageName(project.pages, pageId)}에서 시작`
        : "시작 페이지 없음",
      items: items.sort((a, b) => compareNames(a.name, b.name)),
    }))
    .sort(
      (a, b) =>
        Number(a.id === "none") - Number(b.id === "none") ||
        compareNames(a.title, b.title),
    );
}

/** 지나는 페이지마다의 순서. 여러 번 지나는 페이지는 처음 순서다. */
export function pageOrder(scenario: ScenarioDocument): Map<Id, number> {
  const order = new Map<Id, number>();
  executionOrder(scenario).forEach((stepId, index) => {
    const step = scenario.steps.find((item) => item.id === stepId);
    if (step && !order.has(step.pageId)) order.set(step.pageId, index + 1);
  });
  return order;
}

/** '프로젝트 주소 localhost:3000' */
export function addressLine(
  project: ProjectContents,
  scenario: ScenarioDocument,
): string {
  const used = resolveInspectionUrl(project, scenario);
  if (!used) return "검수 주소 없음";
  const from =
    used.from === "project" ? "프로젝트 주소" : "이 시나리오에만 정한 주소";
  return `${from} ${shortAddress(used.url)}`;
}
