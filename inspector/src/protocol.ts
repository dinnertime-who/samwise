import { z } from "zod";

/** Rust가 표준 입력으로 한 줄에 하나씩 보내는 요청. */
export const requestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("selfCheck") }),
]);

export type Request = z.infer<typeof requestSchema>;

/** 검수기가 표준 출력으로 한 줄에 하나씩 보내는 메시지. */
export type Message =
  | { type: "selfCheckDone"; browserVersion: string; buttonHeight: number }
  | { type: "failed"; message: string };
