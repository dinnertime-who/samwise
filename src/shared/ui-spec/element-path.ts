import type { ElementKey, ElementPath } from "./format/primitives.ts";

/**
 * 요소 경로는 요소를 정의한 문서의 접두사에 요소 키를 이은 것이다.
 * 페이지(또는 편집 중인 컴포넌트)의 요소는 키 하나이고, 놓은 컴포넌트의
 * 맨 바깥 요소는 놓은 자리의 경로, 안쪽 요소는 `자리/키`다.
 * 컨테이너는 경로에 넣지 않는다.
 */
export function joinPath(
  prefix: ElementPath,
  rest: ElementKey | ElementPath,
): ElementPath {
  if (prefix === "") return rest;
  return rest === "" ? prefix : `${prefix}/${rest}`;
}

export function isWithinPath(
  path: ElementPath,
  ancestor: ElementPath,
): boolean {
  return path === ancestor || path.startsWith(`${ancestor}/`);
}
