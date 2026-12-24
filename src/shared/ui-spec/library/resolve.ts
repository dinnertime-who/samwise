import type { Id } from "../format/primitives.ts";
import type { ComponentLibrary, LibraryComponent, Owner } from "./workspace.ts";

export type ResolveFailure =
  | { reason: "missing" }
  | { reason: "unopenable" }
  | { reason: "duplicateId"; owners: Owner[] }
  | { reason: "otherProject"; owners: Owner[] }
  | { reason: "projectInWorkspace"; owners: Owner[] };

export type ResolveResult =
  { ok: true; component: LibraryComponent } | ({ ok: false } & ResolveFailure);

export interface ResolveScope {
  /** 참조를 적은 문서의 소속 */
  from: Owner;
  /** 지금 연 프로젝트. 겹친 id는 워크스페이스와 이 프로젝트 사이에서 본다 */
  projectId: Owner;
}

export function resolveComponent(
  library: ComponentLibrary,
  id: Id,
  { from, projectId }: ResolveScope,
): ResolveResult {
  const inScope = (owner: Owner) => owner === null || owner === projectId;
  const found = library.components.filter((item) => item.document.id === id);
  const broken = library.unreadable.filter(
    (file) => file.kind === "component" && file.id === id,
  );
  const owners = [
    ...found.map((item) => item.owner),
    ...broken.map((file) => file.projectId),
  ];
  const visible = owners.filter(inScope);
  if (visible.length > 1) {
    return { ok: false, reason: "duplicateId", owners: visible };
  }
  if (owners.length === 0) return { ok: false, reason: "missing" };
  if (from === null && !owners.includes(null)) {
    return { ok: false, reason: "projectInWorkspace", owners };
  }
  if (visible.length === 0) {
    return { ok: false, reason: "otherProject", owners };
  }
  const component = found.find((item) => inScope(item.owner));
  return component
    ? { ok: true, component }
    : { ok: false, reason: "unopenable" };
}
