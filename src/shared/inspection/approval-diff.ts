/*
 * 지난번에 확인한 값과 새 계획의 값이 어디서 다른지 찾는다. 같은지 판단하는 일은 Rust가 하고,
 * 여기서는 확인 창에 보여줄 자리를 고른다. 자리는 `display`의 같은 번호를 가리킨다.
 */
import type { Approval, ApprovalStep } from "./plan.ts";

/** `removed`는 지난번 단계의 번호, `added`는 새 단계의 번호다. 순서만 바뀐 것은 둘 다에 있다 */
export interface ItemChanges {
  removed: number[];
  added: number[];
}

export interface StepChange {
  /** 지난번의 단계 번호. 새로 생긴 단계면 null */
  before: number | null;
  /** 새 계획의 단계 번호. 없어진 단계면 null */
  after: number | null;
  pathChanged: boolean;
  actions: ItemChanges;
  expectations: ItemChanges;
}

export interface ValueChange<T> {
  before: T;
  after: T;
}

export interface ApprovalChanges {
  url: ValueChange<string> | null;
  accountName: ValueChange<string | null> | null;
  /** 달라진 단계만 순서대로 */
  steps: StepChange[];
  /** 로그인 준비에서 달라진 단계 */
  login: StepChange[];
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => key in right && same(left[key], right[key]))
  );
}

type Pair = [before: number | null, after: number | null];

/** `length[i][j]`는 `before`의 i부터, `after`의 j부터의 공통 부분 길이다. */
function commonLengths(
  rows: number,
  columns: number,
  match: (i: number, j: number) => boolean,
): number[][] {
  const length = Array.from({ length: rows + 1 }, () =>
    new Array<number>(columns + 1).fill(0),
  );
  for (let i = rows - 1; i >= 0; i -= 1) {
    const row = length[i] as number[];
    const below = length[i + 1] as number[];
    for (let j = columns - 1; j >= 0; j -= 1) {
      row[j] = match(i, j)
        ? (below[j + 1] ?? 0) + 1
        : Math.max(below[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  return length;
}

/** 가장 긴 공통 부분을 짝짓고, 나머지는 한쪽만 있는 것으로 순서대로 늘어놓는다. */
function align<T>(
  before: T[],
  after: T[],
  matches: (a: T, b: T) => boolean,
): Pair[] {
  const match = (i: number, j: number) =>
    i < before.length &&
    j < after.length &&
    matches(before[i] as T, after[j] as T);
  const length = commonLengths(before.length, after.length, match);
  const at = (i: number, j: number) => length[i]?.[j] ?? 0;
  const pairs: Pair[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    const dropBefore =
      j >= after.length || (i < before.length && at(i + 1, j) >= at(i, j + 1));
    if (match(i, j)) pairs.push([i++, j++]);
    else if (dropBefore) pairs.push([i++, null]);
    else pairs.push([null, j++]);
  }
  return pairs;
}

function itemChanges(before: unknown[], after: unknown[]): ItemChanges {
  const pairs = align(before, after, same);
  return {
    removed: pairs.flatMap(([i, j]) => (i !== null && j === null ? [i] : [])),
    added: pairs.flatMap(([i, j]) => (j !== null && i === null ? [j] : [])),
  };
}

/** 단계는 페이지로 짝짓는다. 가운데에 단계를 넣어도 뒤의 단계는 그대로다. */
function stepChanges(
  before: ApprovalStep[],
  after: ApprovalStep[],
): StepChange[] {
  return align(before, after, (a, b) => a.pageId === b.pageId).flatMap(
    ([i, j]) => {
      const old = i === null ? undefined : before[i];
      const now = j === null ? undefined : after[j];
      const change: StepChange = {
        before: i,
        after: j,
        pathChanged: !!old && !!now && old.path !== now.path,
        actions: itemChanges(old?.actions ?? [], now?.actions ?? []),
        expectations: itemChanges(
          old?.expectations ?? [],
          now?.expectations ?? [],
        ),
      };
      const unchanged =
        old &&
        now &&
        !change.pathChanged &&
        [change.actions, change.expectations].every(
          ({ removed, added }) => removed.length + added.length === 0,
        );
      return unchanged ? [] : [change];
    },
  );
}

const valueChange = <T>(before: T, after: T): ValueChange<T> | null =>
  before === after ? null : { before, after };

export function approvalChanges(
  before: Approval,
  after: Approval,
): ApprovalChanges {
  return {
    url: valueChange(before.url, after.url),
    accountName: valueChange(before.accountName, after.accountName),
    steps: stepChanges(before.steps, after.steps),
    login: stepChanges(before.login ?? [], after.login ?? []),
  };
}
