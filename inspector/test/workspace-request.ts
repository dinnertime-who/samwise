/* 저장소의 워크스페이스 폴더를 Rust가 보내는 `prepare`처럼 읽는다. */
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type AnyDocument,
  serializeDocument,
} from "../../src/shared/ui-spec/index.ts";
import { type PrepareRequest, requestSchema } from "../src/protocol.ts";

export const WORKSPACE = fileURLToPath(
  new URL("./workspace/", import.meta.url),
);

const KINDS: Record<string, string> = {
  components: "component",
  pages: "page",
  roles: "role",
  scenarios: "scenario",
};

function refOf(path: string) {
  const parts = path.split("/");
  if (path === "workspace.samwise") return { kind: "workspace" };
  const projectId = parts[0] === "projects" ? parts[1] : null;
  if (projectId !== null) parts.splice(0, 2);
  if (parts[0] === "project.json") return { kind: "project", projectId };
  const id = parts[1]?.replace(/\.json$/, "");
  return { kind: KINDS[parts[0] ?? ""], projectId, id };
}

export const filePaths = (): string[] =>
  readdirSync(WORKSPACE, { recursive: true, encoding: "utf8" })
    .map((path) => path.split(sep).join("/"))
    .filter((path) => /\.(json|samwise)$/.test(path))
    .sort();

// biome-ignore lint/suspicious/noExplicitAny: 테스트가 문서의 칸을 바로 고친다
export type Documents = Record<string, any>;

export interface RequestOptions {
  scenarioId: string;
  outputDir?: string;
  /** 검수 주소를 바꾼다 */
  url?: string;
  /** 파일 이름(확장자 없이)으로 문서를 고친다 */
  edit?(documents: Documents): void;
}

export function prepareRequest({
  scenarioId,
  outputDir = "/unused",
  url,
  edit,
}: RequestOptions): PrepareRequest {
  const documents: Documents = {};
  const paths = filePaths();
  const nameOf = (path: string) =>
    path.replace(/\.(json|samwise)$/, "").replace(/^projects\/demo\//, "");
  for (const path of paths) {
    const text = readFileSync(join(WORKSPACE, path), "utf8");
    documents[nameOf(path)] = JSON.parse(text);
  }
  if (url) documents.project.inspectionUrl = url;
  edit?.(documents);
  const files = paths.map((path) => ({
    ref: refOf(path),
    text: serializeDocument(documents[nameOf(path)] as AnyDocument),
  }));
  return requestSchema.parse({
    type: "prepare",
    projectId: "demo",
    scenarioId,
    files,
    unreadable: [],
    projects: [{ folder: "demo", id: "demo" }],
    fonts: [],
    outputDir,
  }) as PrepareRequest;
}
