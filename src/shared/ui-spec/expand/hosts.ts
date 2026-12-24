import type { PageDocument } from "../format/documents.ts";
import type { Id } from "../format/primitives.ts";
import type { LibraryComponent, Owner } from "../library/workspace.ts";
import type { ExpandHost } from "./types.ts";

export function pageHost(page: PageDocument, projectId: Id): ExpandHost {
  const { spec, elementNames, elementSettings } = page;
  return {
    spec,
    elementNames,
    elementSettings,
    owner: projectId,
    projectId,
  };
}

export function componentHost(
  { owner, document }: LibraryComponent,
  projectId: Owner = owner,
): ExpandHost {
  const { spec, elementNames, id } = document;
  return { spec, elementNames, owner, projectId, componentId: id };
}
