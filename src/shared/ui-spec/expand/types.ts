import type { BaseElement, OverrideField, Spec } from "../format/elements.ts";
import type { ElementKey, ElementPath, Id } from "../format/primitives.ts";
import type { ResolveFailure } from "../library/resolve.ts";
import type { Owner } from "../library/workspace.ts";

/** 펼칠 문서. 페이지거나 편집 중인 컴포넌트다. */
export interface ExpandHost {
  spec: Spec;
  elementNames: Record<ElementKey, string>;
  elementSettings?: Record<ElementPath, unknown>;
  /** 문서의 소속 */
  owner: Owner;
  /** 지금 연 프로젝트 */
  projectId: Owner;
  /** 컴포넌트를 펼칠 때 그 id */
  componentId?: Id;
}

export interface ExpandedSpec {
  root: ElementPath;
  elements: Record<ElementPath, BaseElement>;
}

/** 어느 문서의 어느 요소인지. definedIn이 null이면 펼친 페이지다. */
export interface ElementLocation {
  definedIn: Id | null;
  elementKey: ElementKey;
}

/** 거쳐 온 컴포넌트 자리 */
export interface PlacementStep extends ElementLocation {
  path: ElementPath;
  componentId: Id;
  componentName: string;
}

export interface ElementOrigin {
  source: ElementLocation;
  /** 바깥부터 안쪽 순서. 첫 항목이 펼친 문서에 놓은 자리다 */
  placements: PlacementStep[];
  /** 가장 바깥 문서가 붙인 요소 이름 */
  name?: string;
}

export type UnresolvedReason =
  | ResolveFailure
  | { reason: "cycle" }
  | { reason: "tooLarge" }
  | { reason: "strayChildren"; childKeys: ElementKey[] };

/** 그리지 못한 자리 */
export type Unresolved = UnresolvedReason & {
  path: ElementPath;
  componentId: Id;
};

/** 없어진 안쪽 요소에 남은 값 */
export type StaleValue =
  | {
      type: "override";
      path: ElementPath;
      placement: ElementPath;
      fields: OverrideField[];
    }
  | { type: "elementSetting"; path: ElementPath };

export interface Expansion {
  spec: ExpandedSpec;
  origins: Record<ElementPath, ElementOrigin>;
  unresolved: Unresolved[];
  stale: StaleValue[];
}
