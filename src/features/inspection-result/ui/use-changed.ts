import { useDeferredValue, useMemo } from "react";
import { useWorkspace, workspaceContents } from "../../../entities/workspace";
import { type Id, scenarioHash } from "../../../shared/ui-spec";

/**
 * 검수한 뒤에 명세가 바뀌었는지. 저장하지 않은 고침도 본다. 글꼴 파일을 아직 못 읽었거나
 * 결과가 없으면 거짓이다. 계산은 입력을 막지 않게 뒤로 미룬다.
 */
export function useChanged(
  projectId: Id,
  scenarioId: Id,
  specHash: string | undefined,
): boolean {
  const contents = useDeferredValue(useWorkspace(workspaceContents), null);
  const fonts = useDeferredValue(
    useWorkspace((state) => state.fonts.files),
    null,
  );
  const current = useMemo(() => {
    const project = contents?.projects.find((item) => item.id === projectId);
    const found = project?.scenarios.some((item) => item.id === scenarioId);
    if (!(specHash && contents && fonts && found)) return null;
    return scenarioHash(contents, { projectId, scenarioId, fonts });
  }, [contents, fonts, projectId, scenarioId, specHash]);
  return current !== null && current !== specHash;
}
