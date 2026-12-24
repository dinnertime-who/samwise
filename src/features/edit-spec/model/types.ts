import type {
  BaseElement,
  ComponentRefElement,
  Editable,
  ElementKey,
  ElementPath,
  ExpandHost,
  Expansion,
  LibraryComponent,
  WorkspaceContents,
} from "../../../shared/ui-spec/index.ts";

/** 고치는 문서 하나와 그것을 펼친 결과 */
export interface SpecContext {
  /** 컴포넌트와 페이지 문서에는 이름이 있다. */
  document: Editable & { name?: string };
  host: ExpandHost;
  expansion: Expansion;
  library: WorkspaceContents;
}

/** 선택한 것이 문서의 무엇인지 */
export type Target =
  /** 이 문서가 직접 가진 기본 요소. 놓은 컴포넌트에 넣은 자식도 여기에 든다. */
  | { type: "own"; path: ElementPath; key: ElementKey; element: BaseElement }
  /** 이 문서에 놓은 컴포넌트 */
  | {
      type: "placement";
      path: ElementPath;
      key: ElementKey;
      element: ComponentRefElement;
      /** 그리지 못한 자리면 null */
      component: LibraryComponent | null;
      /** 원본이 요소 하나 */
      single: boolean;
    }
  /** 놓은 컴포넌트의 안쪽 요소 */
  | {
      type: "inner";
      path: ElementPath;
      /** 바깥 문서에 놓은 자리 */
      key: ElementKey;
      relative: ElementPath;
      element: BaseElement;
      /** 이 요소를 정한 원본 */
      component: LibraryComponent | null;
    };

/** 문서를 바꾼 결과. `select`는 바꾼 뒤 선택할 경로다. */
export interface Change<D extends Editable = Editable> {
  document: D;
  select: ElementPath | null;
}
