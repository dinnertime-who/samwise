/* 검수에 고정한 명세로 실행 계획을 만든다. 브라우저를 열지 않는다. */
import type {
  Approval,
  ApprovalStep,
  ApprovalTarget,
  DesignElement,
  DisplayStep,
  DisplayTarget,
  PlanDisplay,
  Refusal,
  RunPlan,
} from "../../src/shared/inspection/index.ts";
import {
  type Action,
  type ElementPath,
  type Expansion,
  type Expectation,
  executionOrder,
  expandSpec,
  findRunProblems,
  type HashFont,
  type Id,
  isGenericFamily,
  type PageDocument,
  type ProjectContents,
  pageHost,
  resolveInspectionUrl,
  type ScenarioDocument,
  scenarioHash,
  type Viewport,
  type WorkspaceContents,
} from "../../src/shared/ui-spec/index.ts";
import { designElements } from "./design/elements.ts";
import { nonLocalHost } from "./localhost.ts";
import { readContents } from "./plan-contents.ts";
import type { PreparedFont, PrepareRequest } from "./protocol.ts";

export interface FlowStep {
  stepId: Id;
  pageId: Id;
  pageName: string;
  /** 페이지의 URL 경로 */
  path: string;
  elements: DesignElement[];
  expectations: Expectation[];
  /** 다음 단계로 가는 연결. 마지막 단계는 null */
  next: { connectionId: Id; actions: Action[] } | null;
  display: DisplayStep;
}

/** 실행에 필요한 것. 검수기 밖으로 나가지 않는다. */
export interface Job {
  url: string;
  accountName: string | null;
  viewport: Viewport;
  specHash: string;
  steps: FlowStep[];
  login: FlowStep[];
  /** 설계 페이지에 그릴, 검수하는 시나리오의 페이지 */
  pages: Record<Id, Expansion>;
  fonts: PreparedFont[];
  /** `fonts/`에 파일이 없어 기기에 있어야 하는 글꼴 */
  deviceFonts: string[];
}

export type Plan =
  | { ok: false; refusal: Refusal }
  | {
      ok: true;
      plan: RunPlan;
      origins: string[];
      account: { roleId: Id } | null;
      job: Job;
    };

/** `card/button`이면 card 자리의 이름과 button의 이름을 잇는다. */
function targetName(elements: DesignElement[], path: ElementPath): string {
  const byPath = new Map(elements.map((element) => [element.path, element]));
  const keys = path.split("/");
  return keys
    .map((key, index) => {
      const element = byPath.get(keys.slice(0, index + 1).join("/"));
      if (!element) return null;
      if (element.name) return element.name;
      if (element.type === "Input") return element.label || key;
      return "text" in element ? element.text || key : key;
    })
    .filter((name) => name !== null)
    .join(" / ");
}

function approvalTarget(
  elements: DesignElement[],
  path: ElementPath,
): ApprovalTarget {
  const element = elements.find((item) => item.path === path);
  if (!element) throw new Error(`요소 ${path}가 없습니다`);
  let text: string | null = null;
  if (element.type === "Input") text = element.label;
  else if (element.type !== "Container") text = element.text;
  return {
    key: path,
    type: element.type,
    text,
    selector: element.selector ?? null,
  };
}

/** 대상과 입력값을 모두 고른 것은 `findRunProblems`가 확인했다. */
function chosen<T>(value: T | null): T {
  if (value === null) throw new Error("대상이나 입력값이 없습니다");
  return value;
}

function mapExpectation<R>(
  item: Expectation,
  target: (path: ElementPath) => R,
) {
  if (item.type === "path") return { type: item.type, path: item.path };
  const found = target(chosen(item.target));
  if (item.type === "visible") return { type: item.type, target: found };
  return { type: item.type, target: found, text: item.text };
}

function mapAction<R>(action: Action, target: (path: ElementPath) => R) {
  const found = target(chosen(action.target));
  if (action.type === "click") return { type: action.type, target: found };
  return { type: action.type, target: found, value: chosen(action.value) };
}

interface FlowSource {
  workspace: WorkspaceContents;
  project: ProjectContents;
  scenario: ScenarioDocument;
}

/** 시나리오의 단계를 실행 순서대로 만들고, 지나는 페이지를 `pages`에 모은다. */
function flow(
  { workspace, project, scenario }: FlowSource,
  pages: Record<Id, Expansion>,
): FlowStep[] {
  return executionOrder(scenario).map((stepId) => {
    const step = scenario.steps.find((item) => item.id === stepId);
    const page = project.pages.find((item) => item.id === step?.pageId);
    if (!(step && page)) throw new Error(`단계 ${stepId}의 페이지가 없습니다`);
    const expansion = expandSpec(workspace, pageHost(page, project.id));
    pages[page.id] = expansion;
    const elements = designElements(expansion, page.elementSettings);
    const line = scenario.connections.find((item) => item.from === stepId);
    const next = line ? { connectionId: line.id, actions: line.actions } : null;
    return {
      stepId,
      pageId: page.id,
      pageName: page.name,
      path: page.path,
      elements,
      expectations: step.expectations,
      next,
      display: displayStep(
        page,
        { stepId, expectations: step.expectations },
        {
          next,
          elements,
        },
      ),
    };
  });
}

function displayStep(
  page: PageDocument,
  { stepId, expectations }: { stepId: Id; expectations: Expectation[] },
  { next, elements }: Pick<FlowStep, "next" | "elements">,
): DisplayStep {
  const target = (path: ElementPath): DisplayTarget => ({
    path,
    name: targetName(elements, path),
  });
  return {
    stepId,
    pageId: page.id,
    pageName: page.name,
    path: page.path,
    expectations: expectations.map((item) => mapExpectation(item, target)),
    actions: (next?.actions ?? []).map((item) => mapAction(item, target)),
  };
}

function approvalStep(step: FlowStep): ApprovalStep {
  const target = (path: ElementPath) => approvalTarget(step.elements, path);
  return {
    pageId: step.pageId,
    path: step.path,
    expectations: step.expectations.map((item) => mapExpectation(item, target)),
    actions: (step.next?.actions ?? []).map((item) => mapAction(item, target)),
  };
}

/** 그릴 페이지의 글꼴 가운데 파일도 없고 브라우저의 기본 글꼴도 아닌 것 */
function fontsWithoutFile(
  pages: Record<Id, Expansion>,
  fonts: HashFont[],
): string[] {
  const known = new Set(fonts.map((font) => font.family));
  const used = Object.values(pages).flatMap(({ spec }) =>
    Object.values(spec.elements).flatMap((element) =>
      element.type === "Container" ? [] : [element.props.fontFamily],
    ),
  );
  return [...new Set(used)]
    .filter((family) => !(isGenericFamily(family) || known.has(family)))
    .sort();
}

const usesPassword = (steps: FlowStep[]) =>
  steps.some((step) =>
    step.next?.actions.some(
      (action) =>
        action.type === "fill" && action.value?.type === "accountPassword",
    ),
  );

export function makePlan(request: PrepareRequest): Plan {
  const { projectId, scenarioId, fonts } = request;
  const workspace = readContents(request);
  const refusal: Refusal = {
    problems: findRunProblems(workspace, { projectId, scenarioId }),
    missingFonts: [],
    noUrl: false,
    nonLocalHost: null,
  };
  const project = workspace.projects.find((item) => item.id === projectId);
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  if (!(project && scenario)) return { ok: false, refusal };

  const address = resolveInspectionUrl(project, scenario);
  refusal.noUrl = !address;
  if (address) refusal.nonLocalHost = nonLocalHost(address.url);
  if (refusal.problems.length > 0) return { ok: false, refusal };

  const role = project.roles.find((item) => item.id === scenario.roleId);
  const pages: Record<Id, Expansion> = {};
  const steps = flow({ workspace, project, scenario }, pages);
  const login = project.scenarios.find(
    (item) => scenario.startLoggedIn && item.id === role?.loginScenarioId,
  );
  const loginSteps = login
    ? flow({ workspace, project, scenario: login }, {})
    : [];
  if (!address || refusal.nonLocalHost) {
    return { ok: false, refusal };
  }

  const accountName = role?.accountName ?? null;
  const approval: Approval = {
    url: address.url,
    accountName,
    steps: steps.map(approvalStep),
    login: login ? loginSteps.map(approvalStep) : null,
  };
  const display: PlanDisplay = {
    url: address.url,
    urlFrom: address.from,
    accountName,
    steps: steps.map((step) => step.display),
    login: login ? loginSteps.map((step) => step.display) : null,
  };
  const needsPassword = usesPassword(steps) || usesPassword(loginSteps);
  return {
    ok: true,
    plan: { approval, display },
    origins: [new URL(address.url).origin],
    account: role && needsPassword ? { roleId: role.id } : null,
    job: {
      url: address.url,
      accountName,
      viewport: scenario.viewport,
      specHash: scenarioHash(workspace, { projectId, scenarioId, fonts }),
      steps,
      login: loginSteps,
      pages,
      fonts,
      deviceFonts: fontsWithoutFile(pages, fonts),
    },
  };
}
