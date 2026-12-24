/* Rust와 표준 입출력으로 주고받는 메시지. 한 줄에 JSON 하나다. */
import { z } from "zod";
import type {
  Progress,
  Refusal,
  RunPlan,
  RunResult,
} from "../../src/shared/inspection/index.ts";
import type { Id } from "../../src/shared/ui-spec/index.ts";

/** 명세의 id. 결과와 요청에 쓰기 전에 형식을 확인한다 */
const id = z.string().regex(/^[a-z0-9]{1,64}$/);

const specRef = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("workspace") }),
  z.object({ kind: z.literal("project"), projectId: id }),
  z.object({
    kind: z.literal("component"),
    projectId: id.nullable(),
    id,
  }),
  z.object({
    kind: z.literal(["page", "role", "scenario"]),
    projectId: id,
    id,
  }),
]);

/** 고정한 글꼴 파일 하나. `path`는 복사본이다 */
const font = z.object({
  family: z.string(),
  weightMin: z.number(),
  weightMax: z.number(),
  italic: z.boolean(),
  fileName: z.string(),
  hash: z.string(),
  path: z.string(),
});

const prepare = z.object({
  type: z.literal("prepare"),
  projectId: id,
  scenarioId: id,
  files: z.array(z.object({ ref: specRef, text: z.string() })),
  unreadable: z.array(z.object({ path: z.string(), reason: z.string() })),
  /** `projects/` 아래의 폴더와 그 id. 읽지 못한 파일의 소속을 안다 */
  projects: z.array(z.object({ folder: z.string(), id: id.nullable() })),
  fonts: z.array(font),
  outputDir: z.string().min(1),
});

export const requestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("selfCheck") }),
  prepare,
  z.object({
    type: z.literal("run"),
    password: z.string().min(1).nullable(),
    allowedOrigins: z.array(z.string()),
  }),
  z.object({ type: z.literal("cancel") }),
]);

export type Request = z.infer<typeof requestSchema>;
export type PrepareRequest = z.infer<typeof prepare>;
export type PreparedFont = z.infer<typeof font>;

/** 검수기가 표준 출력으로 보내는 메시지. */
export type Message =
  | { type: "selfCheckDone"; browserVersion: string; buttonHeight: number }
  | ({ type: "refused" } & Refusal)
  | {
      type: "planned";
      plan: RunPlan;
      origins: string[];
      account: { roleId: Id } | null;
    }
  | { type: "progress"; progress: Progress }
  | { type: "finished"; result: RunResult }
  /** `run` 전에 취소하면 결과가 없다 */
  | { type: "canceled"; result: RunResult | null }
  /** 검수 중단됨. 통과도 실패도 아니다 */
  | { type: "failed"; message: string };
