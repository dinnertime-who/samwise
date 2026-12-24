import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useWorkspace, workspaceContents } from "../../../entities/workspace";
import {
  type HashFont,
  type Id,
  scenarioHash,
  type WorkspaceContents,
} from "../../../shared/ui-spec";

/** 저장까지 끝나 명세가 잠잠해지는 시간. 치는 동안에는 다시 계산하지 않는다. */
const SETTLE_MS = 700;

type Hashed = { fonts: readonly HashFont[]; hash: string };

/** 같은 명세의 값은 화면의 여러 곳이 한 번만 계산해 나눠 쓴다. */
const hashes = new WeakMap<WorkspaceContents, Map<string, Hashed>>();

function hashOf(
  contents: WorkspaceContents,
  projectId: Id,
  scenarioId: Id,
  fonts: readonly HashFont[],
): string {
  const known = hashes.get(contents) ?? new Map<string, Hashed>();
  hashes.set(contents, known);
  const key = `${projectId}/${scenarioId}`;
  const found = known.get(key);
  if (found?.fonts === fonts) return found.hash;
  const hash = scenarioHash(contents, { projectId, scenarioId, fonts });
  known.set(key, { fonts, hash });
  return hash;
}

function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(() => value), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * 검수한 뒤에 명세가 바뀌었는지. 저장하지 않은 고침도 본다. 글꼴 파일을 아직 못 읽었거나
 * 결과가 없으면 거짓이다. 계산은 입력을 막지 않게 고침이 잠잠해진 뒤로 미룬다.
 */
export function useChanged(
  projectId: Id,
  scenarioId: Id,
  specHash: string | undefined,
): boolean {
  const contents = useDeferredValue(
    useSettled(useWorkspace(workspaceContents)),
    null,
  );
  const fonts = useDeferredValue(
    useWorkspace((state) => state.fonts.files),
    null,
  );
  const current = useMemo(() => {
    const project = contents?.projects.find((item) => item.id === projectId);
    const found = project?.scenarios.some((item) => item.id === scenarioId);
    if (!(specHash && contents && fonts && found)) return null;
    return hashOf(contents, projectId, scenarioId, fonts);
  }, [contents, fonts, projectId, scenarioId, specHash]);
  return current !== null && current !== specHash;
}
