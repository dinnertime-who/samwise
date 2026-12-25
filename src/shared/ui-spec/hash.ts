import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { expandSpec } from "./expand/expand.ts";
import { pageHost } from "./expand/hosts.ts";
import type { PageDocument, ScenarioDocument } from "./format/documents.ts";
import { isTextual } from "./format/elements.ts";
import { resolveInspectionUrl } from "./format/inspection-url.ts";
import type { Id } from "./format/primitives.ts";
import {
  findProject,
  type ProjectContents,
  type WorkspaceContents,
} from "./library/workspace.ts";
import { own } from "./record.ts";

export interface HashRequest {
  projectId: Id;
  scenarioId: Id;
  /** `fonts/`의 글꼴 파일 전부. 기기 글꼴은 넣지 않는다 */
  fonts: readonly HashFont[];
}

/** 글꼴 파일 하나에서 그려지는 모양을 정하는 값 */
export interface HashFont {
  family: string;
  weightMin: number;
  weightMax: number;
  italic: boolean;
  /** 파일 내용의 해시 */
  hash: string;
}

interface Projection {
  workspace: WorkspaceContents;
  project: ProjectContents;
  /** 펼친 페이지가 쓰는 글꼴 이름을 모은다 */
  fonts: Set<string>;
}

const byId = <T extends { id: string }>(items: T[]) =>
  [...items].sort((a, b) => (a.id < b.id ? -1 : 1));

/** 키 순서와 상관없이 같은 값은 같은 글자가 된다. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_, item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return item;
    }
    const entries = Object.entries(item);
    return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)));
  });
}

function projectPage(projection: Projection, page: PageDocument) {
  const { workspace, project, fonts } = projection;
  const { spec, unresolved } = expandSpec(
    workspace,
    pageHost(page, project.id),
  );
  for (const element of Object.values(spec.elements)) {
    if (isTextual(element)) fonts.add(element.props.fontFamily);
  }
  const settings = Object.entries(page.elementSettings).filter(
    ([path, setting]) =>
      own(spec.elements, path) && Object.keys(setting).length > 0,
  );
  return {
    id: page.id,
    path: page.path,
    spec,
    unresolved,
    elementSettings: Object.fromEntries(settings),
  };
}

/** 위치, 이름, 분류는 담지 않는다. */
function projectFlow(projection: Projection, scenario: ScenarioDocument) {
  const pageIds = new Set(scenario.steps.map((step) => step.pageId));
  const pages = projection.project.pages.filter((page) => pageIds.has(page.id));
  return {
    startStepId: scenario.startStepId,
    steps: byId(scenario.steps).map(({ id, pageId, expectations }) => ({
      id,
      pageId,
      expectations,
    })),
    connections: byId(scenario.connections),
    pages: byId(pages).map((page) => projectPage(projection, page)),
  };
}

/** 한 글꼴의 파일 전부. 넘긴 순서와 상관없이 같은 글자가 된다. */
function familyFiles(files: readonly HashFont[], family: string): string[] {
  return files
    .filter((file) => file.family === family)
    .map(({ weightMin, weightMax, italic, hash }) =>
      canonicalJson({ weightMin, weightMax, italic, hash }),
    )
    .sort();
}

/**
 * 검수 결과가 지금 명세의 것인지 판단하는 값. 검수기와 화면이 함께 쓴다.
 * 로그인 준비는 검수하는 시나리오의 주소, 계정, 화면 크기를 쓴다.
 */
export function scenarioHash(
  workspace: WorkspaceContents,
  { projectId, scenarioId, fonts: files }: HashRequest,
): string {
  const project = findProject(workspace, projectId);
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  if (!(project && scenario)) {
    throw new Error(`시나리오 ${scenarioId}가 없습니다`);
  }
  const projection: Projection = { workspace, project, fonts: new Set() };
  const role = project.roles.find((item) => item.id === scenario.roleId);
  const loginId = scenario.startLoggedIn ? role?.loginScenarioId : undefined;
  const login = project.scenarios.find((item) => item.id === loginId);
  const value = {
    inspectionUrl: resolveInspectionUrl(project, scenario)?.url ?? null,
    accountName: role?.accountName ?? null,
    viewport: scenario.viewport,
    startLoggedIn: scenario.startLoggedIn,
    flow: projectFlow(projection, scenario),
    login: login ? projectFlow(projection, login) : null,
  };
  const fonts = [...projection.fonts]
    .sort()
    .map((family) => [family, familyFiles(files, family)]);
  return bytesToHex(sha256(utf8ToBytes(canonicalJson({ ...value, fonts }))));
}
