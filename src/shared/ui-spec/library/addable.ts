import type { Id } from "../format/primitives.ts";
import { referencedIds } from "./refs.ts";
import { resolveComponent } from "./resolve.ts";
import type { ComponentLibrary, LibraryComponent, Owner } from "./workspace.ts";

export interface AdditionHost {
  owner: Owner;
  projectId: Owner;
  /** 컴포넌트를 편집하고 있으면 그 id */
  componentId?: Id;
}

export interface AddableComponent {
  component: LibraryComponent;
  blocked?: "containsSelf";
}

/** component가 id인 컴포넌트이거나 바로 또는 여러 단계를 거쳐 담는지 */
function contains(
  library: ComponentLibrary,
  component: LibraryComponent,
  { id, projectId }: { id: Id; projectId: Owner },
): boolean {
  const seen = new Set<LibraryComponent>([component]);
  for (const { owner, document } of seen) {
    if (document.id === id) return true;
    for (const inner of referencedIds(document.spec)) {
      const found = resolveComponent(library, inner, {
        from: owner,
        projectId,
      });
      if (found.ok) seen.add(found.component);
      else if (inner === id) return true;
    }
  }
  return false;
}

/** 요소 추가 목록. 쓸 수 있는 컴포넌트만 담고, 자기를 담게 되는 것은 이유를 단다. */
export function listAddableComponents(
  library: ComponentLibrary,
  { owner, projectId, componentId }: AdditionHost,
): AddableComponent[] {
  return library.components.flatMap((component) => {
    const found = resolveComponent(library, component.document.id, {
      from: owner,
      projectId,
    });
    if (!found.ok || found.component !== component) return [];
    const self =
      componentId !== undefined &&
      contains(library, component, { id: componentId, projectId });
    return [{ component, ...(self && { blocked: "containsSelf" as const }) }];
  });
}
