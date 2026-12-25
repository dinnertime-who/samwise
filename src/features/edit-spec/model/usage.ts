import {
  type DocumentRef,
  findComponentUsage,
} from "../../../shared/ui-spec/index.ts";
import type { SpecContext } from "./types.ts";

/** 고치는 컴포넌트를 쓰는 곳. 페이지를 고치고 있으면 비어 있다. */
export function findComponentPlaces({
  library,
  host,
}: SpecContext): DocumentRef[] {
  if (!host.componentId) return [];
  const usage = findComponentUsage(library, {
    projectId: host.owner,
    id: host.componentId,
  });
  const component = (projectId: string | null) => (id: string) => ({
    kind: "component" as const,
    projectId,
    id,
  });
  return [
    ...usage.workspaceComponentIds.map(component(null)),
    ...usage.projects.flatMap(({ projectId, componentIds, pageIds }) => [
      ...componentIds.map(component(projectId)),
      ...pageIds.map((id) => ({ kind: "page" as const, projectId, id })),
    ]),
  ];
}
