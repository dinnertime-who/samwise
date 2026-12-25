import {
  type Action,
  type ComponentDocument,
  type Connection,
  CURRENT_FORMAT_VERSION,
  type PageDocument,
  type ProjectDocument,
  type RoleDocument,
  type ScenarioDocument,
  type Step,
  type WorkspaceDocument,
} from "../format/documents.ts";
import type { BaseElementType, Spec } from "../format/elements.ts";
import type { Id, Position, Viewport } from "../format/primitives.ts";
import { createArtboard, createElement } from "./elements.ts";
import { createId } from "./ids.ts";

export const DEFAULT_VIEWPORT: Viewport = { width: 1440, height: 900 };

function header(name: string) {
  return {
    formatVersion: CURRENT_FORMAT_VERSION,
    id: createId(),
    name,
  } as const;
}

export function createWorkspace(name: string): WorkspaceDocument {
  return header(name);
}

export function createProject(name: string): ProjectDocument {
  return header(name);
}

export function createComponent({
  name,
  category,
  type,
}: {
  name: string;
  category: string;
  type: BaseElementType;
}): ComponentDocument {
  const root = createId();
  const element = type === "Container" ? createArtboard() : createElement(type);
  return {
    ...header(name),
    category,
    spec: { root, elements: { [root]: element } },
    elementNames: {},
  };
}

/** 맨 바깥 컨테이너는 화면을 채운다. */
function pageSpec(): Spec {
  const root = createId();
  const container = createElement("Container");
  container.props.height = { mode: "fill" };
  return { root, elements: { [root]: container } };
}

export function createPage({
  name,
  category = "",
  path = "/",
  position = { x: 0, y: 0 },
}: {
  name: string;
  category?: string;
  path?: string;
  position?: Position;
}): PageDocument {
  return {
    ...header(name),
    category,
    path,
    spec: pageSpec(),
    elementNames: {},
    elementSettings: {},
    position,
  };
}

export function createRole(name: string, accountName = ""): RoleDocument {
  return { ...header(name), accountName };
}

export function createScenario({
  name,
  viewport = DEFAULT_VIEWPORT,
}: {
  name: string;
  viewport?: Viewport;
}): ScenarioDocument {
  return {
    ...header(name),
    startStepId: null,
    startLoggedIn: false,
    viewport: { ...viewport },
    steps: [],
    connections: [],
  };
}

export function createStep(
  pageId: Id,
  position: Position = { x: 0, y: 0 },
): Step {
  return { id: createId(), pageId, expectations: [], position };
}

export function createConnection(
  from: Id,
  to: Id,
  actions: Action[] = [],
): Connection {
  return { id: createId(), from, to, actions };
}
