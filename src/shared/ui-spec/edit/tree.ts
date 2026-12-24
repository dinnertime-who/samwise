import type { Spec } from "../format/elements.ts";
import type { ElementKey } from "../format/primitives.ts";
import { own } from "../record.ts";

/** key와 그 안의 모든 요소 */
export function subtreeKeys(spec: Spec, key: ElementKey): Set<ElementKey> {
  const keys = new Set<ElementKey>(own(spec.elements, key) ? [key] : []);
  for (const current of keys) {
    for (const child of own(spec.elements, current)?.children ?? []) {
      keys.add(child);
    }
  }
  return keys;
}

export function findParent(
  spec: Spec,
  key: ElementKey,
): { parent: ElementKey; index: number } | null {
  for (const [parent, element] of Object.entries(spec.elements)) {
    const children: ElementKey[] = element.children;
    const index = children.indexOf(key);
    if (index >= 0) return { parent, index };
  }
  return null;
}
