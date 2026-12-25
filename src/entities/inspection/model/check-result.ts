import {
  RESULT_FORMAT_VERSION,
  type RunResult,
} from "../../../shared/inspection/index.ts";

const NEWER =
  "더 새 버전의 Samwise가 만든 결과라 열 수 없습니다. Samwise를 새 버전으로 바꿔 주세요.";
export const BROKEN = "결과 파일이 깨져 읽을 수 없습니다. 다시 검수해 주세요.";

/** Rust는 결과 파일의 내용을 그대로 준다. 화면이 읽을 수 있는 것만 통과시킨다. */
export function checkResult(
  value: unknown,
): { ok: true; result: RunResult } | { ok: false; reason: string } {
  const read = value as Partial<RunResult> | null;
  const version: unknown = read?.formatVersion;
  if (typeof version === "number" && version > RESULT_FORMAT_VERSION) {
    return { ok: false, reason: NEWER };
  }
  const whole =
    version === RESULT_FORMAT_VERSION &&
    typeof read?.finishedAt === "number" &&
    typeof read.url === "string" &&
    typeof read.specHash === "string" &&
    Array.isArray(read.pages) &&
    read.pages.every((page) => typeof page?.stepId === "string");
  return whole
    ? { ok: true, result: read as RunResult }
    : { ok: false, reason: BROKEN };
}
