import {
  type ComponentDocument,
  type Expansion,
  expandSpec,
  type Id,
  type PageDocument,
  pageHost,
  type WorkspaceContents,
} from "../../../shared/ui-spec";

/** 펼치기에 쓰는 컴포넌트 쪽의 입력 */
interface Library {
  documents: ComponentDocument[];
  /** 읽지 못한 파일. 그리지 못한 이유가 달라진다. */
  unreadable: string;
}

const libraries = new WeakMap<WorkspaceContents, Library>();

function libraryOf(contents: WorkspaceContents): Library {
  let library = libraries.get(contents);
  if (!library) {
    library = {
      documents: contents.components.map(({ document }) => document),
      unreadable: contents.unreadable
        .map(({ kind, projectId, id }) => `${kind}/${projectId}/${id}`)
        .join(),
    };
    libraries.set(contents, library);
  }
  return library;
}

const sameLibrary = (a: Library, b: Library) =>
  a === b ||
  (a.unreadable === b.unreadable &&
    a.documents.length === b.documents.length &&
    a.documents.every((document, index) => document === b.documents[index]));

interface Entry {
  page: Pick<PageDocument, "elementNames" | "elementSettings">;
  projectId: Id;
  library: Library;
  expansion: Expansion;
}

const cache = new WeakMap<PageDocument["spec"], Entry>();

/**
 * 페이지를 펼친 결과. 요소와 컴포넌트가 그대로면 같은 객체를 돌려줘, 위치나 이름만 바뀐
 * 페이지는 다시 그리지 않는다.
 */
export function expansionOf(
  contents: WorkspaceContents,
  page: PageDocument,
  projectId: Id,
): Expansion {
  const library = libraryOf(contents);
  const hit = cache.get(page.spec);
  if (
    hit &&
    hit.projectId === projectId &&
    hit.page.elementNames === page.elementNames &&
    hit.page.elementSettings === page.elementSettings &&
    sameLibrary(hit.library, library)
  ) {
    hit.library = library;
    return hit.expansion;
  }
  const expansion = expandSpec(contents, pageHost(page, projectId));
  cache.set(page.spec, { page, projectId, library, expansion });
  return expansion;
}
