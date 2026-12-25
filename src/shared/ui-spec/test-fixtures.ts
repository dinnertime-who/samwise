import {
  type ComponentDocument,
  CURRENT_FORMAT_VERSION,
  createComponentRef,
  createElement,
  createPage,
  type LibraryComponent,
  type Owner,
  type PageDocument,
  type Spec,
  type SpecElement,
  type WorkspaceContents,
} from "./index.ts";

export const PROJECT = "admin";
export const OTHER = "customer";

export function container(...children: string[]) {
  return { ...createElement("Container"), children };
}

export function ref(componentId: string, ...children: string[]) {
  return { ...createComponentRef(componentId), children };
}

export function text(value: string) {
  const element = createElement("Text");
  element.props.text = value;
  return element;
}

export function component(
  owner: Owner,
  id: string,
  elements: Record<string, SpecElement>,
): LibraryComponent {
  const document: ComponentDocument = {
    formatVersion: CURRENT_FORMAT_VERSION,
    id,
    name: id,
    category: "",
    spec: { root: "root", elements },
    elementNames: {},
  };
  return { owner, document };
}

export function page(id: string, elements: Spec["elements"]): PageDocument {
  return {
    ...createPage({ name: id }),
    id,
    spec: { root: "root", elements },
  };
}

export function workspace(
  components: LibraryComponent[],
  pages: PageDocument[] = [],
): WorkspaceContents {
  return {
    components,
    unreadable: [],
    projects: [
      { id: PROJECT, pages, roles: [], scenarios: [] },
      { id: OTHER, pages: [], roles: [], scenarios: [] },
    ],
  };
}
