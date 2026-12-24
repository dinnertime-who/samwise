import { own } from "../record.ts";
import type { Spec } from "./elements.ts";
import { issueAt, type ParseIssue } from "./issues.ts";

/** root와 children이 가리키는 요소가 모두 있고, 전체가 하나의 트리인지 확인한다. */
export function findTreeProblems(spec: Spec): ParseIssue[] {
  if (!own(spec.elements, spec.root)) {
    return [issueAt(["spec", "root"], "root가 가리키는 요소가 없습니다")];
  }
  const issues: ParseIssue[] = [];
  const parented = new Set<string>([spec.root]);
  const queue = [spec.root];
  for (let index = 0; index < queue.length; index += 1) {
    const key = queue[index];
    for (const child of own(spec.elements, key)?.children ?? []) {
      const path = ["spec", "elements", key, "children"];
      if (!own(spec.elements, child)) {
        issues.push(issueAt(path, `자식 요소 ${child}가 없습니다`));
      } else if (parented.has(child)) {
        issues.push(issueAt(path, `요소 ${child}를 두 번 넣었거나 순환합니다`));
      } else {
        parented.add(child);
        queue.push(child);
      }
    }
  }
  for (const key of Object.keys(spec.elements)) {
    if (!parented.has(key)) {
      issues.push(
        issueAt(["spec", "elements", key], "root에서 이어지지 않는 요소입니다"),
      );
    }
  }
  return issues;
}
