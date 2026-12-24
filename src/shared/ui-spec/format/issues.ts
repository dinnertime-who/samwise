export interface ParseIssue {
  /** 문서 안의 위치. 예: `spec.elements.abc.props.color`. 문서 전체면 빈 글자 */
  path: string;
  message: string;
}

export function issueAt(
  path: readonly PropertyKey[],
  message: string,
): ParseIssue {
  return { path: path.map(String).join("."), message };
}
