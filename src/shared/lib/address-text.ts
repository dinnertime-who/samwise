import { type InspectionUrlResult, normalizeInspectionUrl } from "../ui-spec";

/**
 * 좁은 자리에 적는 검수 주소. 프로토콜을 빼고 적었을 때 붙는 것과 같은 프로토콜이면 뗀다.
 * 다시 다듬으면 같은 주소가 된다.
 */
export function shortAddress(url: string): string {
  const short = url.replace(/^https?:\/\//, "");
  const again = normalizeInspectionUrl(short);
  return again.ok && again.url === url ? short : url;
}

const REASONS: Record<
  Extract<InspectionUrlResult, { ok: false }>["reason"],
  string
> = {
  invalid: "주소 형식이 아닙니다. 'localhost:3000'처럼 적어 주세요.",
  queryOrFragment: "'?'와 '#'은 적을 수 없습니다. 그 앞까지만 적어 주세요.",
  credentials: "주소에는 아이디와 비밀번호를 적을 수 없습니다.",
};

/** 입력칸에 친 검수 주소. 비우면 `url`이 없고, 못 쓰는 주소면 `error`에 이유가 있다. */
export function readAddress(
  input: string,
): { url: string | undefined; error?: undefined } | { error: string } {
  if (input.trim() === "") return { url: undefined };
  const result = normalizeInspectionUrl(input);
  return result.ok ? { url: result.url } : { error: REASONS[result.reason] };
}
