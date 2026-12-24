import {
  assembleContents,
  type ContentsSource,
  locateFile,
  type ProjectDocument,
  parseDocument,
  type UnreadableFile,
  type WorkspaceContents,
} from "../../src/shared/ui-spec/index.ts";
import type { PrepareRequest } from "./protocol.ts";

/** 읽을 수 있는 파일을 화면과 같은 방법으로 담는다. 형식에 어긋난 것은 읽지 못한 것이다. */
export function readContents({
  files,
  unreadable,
  projects: folders,
}: PrepareRequest): WorkspaceContents {
  const projects: ContentsSource["projects"] = [];
  const documents: (ContentsSource["documents"] extends Iterable<infer Item>
    ? Item
    : never)[] = [];
  const broken: UnreadableFile[] = unreadable.map(({ path }) =>
    locateFile(folders, path),
  );
  for (const { ref, text } of files) {
    if (ref.kind === "workspace") continue;
    const parsed = parseDocument(ref.kind, text);
    const id = "id" in ref ? ref.id : null;
    if (!parsed.ok) {
      broken.push({ kind: ref.kind, projectId: ref.projectId, id });
    } else if (ref.kind === "project") {
      const { inspectionUrl } = parsed.document as ProjectDocument;
      projects.push({ id: ref.projectId, inspectionUrl });
    } else {
      documents.push({
        ref: { kind: ref.kind, projectId: ref.projectId, id: ref.id },
        document: parsed.document as (typeof documents)[number]["document"],
      });
    }
  }
  return assembleContents({ projects, documents, unreadable: broken });
}
