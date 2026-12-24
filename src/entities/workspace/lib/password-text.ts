import type { PasswordStatus } from "../../../shared/api/index.ts";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import { describeError } from "./error-text.ts";

/** 보안 저장소에 등록하는 출처(프로토콜, 호스트, 포트). 주소가 없으면 null. */
export function originOf(address: string | null): string | null {
  return address === null ? null : new URL(address).origin;
}

export interface PasswordText {
  tone: "ok" | "warning";
  /** 짧은 상태. 예: '이 기기에 등록됨' */
  summary: string;
  /** 등록한 출처, 지금 주소와 다른 점, 여는 방법 */
  details: string[];
}

const UNAVAILABLE = {
  locked: "secretStoreLocked",
  denied: "secretStoreDenied",
  failed: "secretStore",
} as const;

/** `address`는 지금 쓸 검수 주소다. */
export function passwordText(
  status: PasswordStatus,
  address: string | null,
): PasswordText {
  if (status.state === "missing") {
    return { tone: "warning", summary: "비밀번호 등록 필요", details: [] };
  }
  if (status.state === "unavailable") {
    const { message, next, detail } = describeError({
      code: UNAVAILABLE[status.reason],
      message: status.message,
    });
    return {
      tone: "warning",
      summary: message,
      details: [detail, next].filter(Boolean),
    };
  }
  const registered = shortAddress(status.origin);
  const origin = originOf(address);
  const details = [`등록한 출처: ${registered}`];
  if (origin === null || origin === status.origin) {
    return { tone: "ok", summary: "이 기기에 등록됨", details };
  }
  return {
    tone: "warning",
    summary: "다른 주소에 등록됨",
    details: [
      ...details,
      `지금 검수 주소 ${shortAddress(origin)}에는 입력하지 않습니다. 비밀번호를 바꿔 다시 등록해 주세요.`,
    ],
  };
}
