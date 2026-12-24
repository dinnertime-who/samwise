/** 화살표, Home, End 로 항목 사이를 옮겨 다니는 규칙. */

export type Axis = "vertical" | "horizontal" | "both";

const STEPS: Record<Axis, Record<string, number>> = {
  vertical: { ArrowUp: -1, ArrowDown: 1 },
  horizontal: { ArrowLeft: -1, ArrowRight: 1 },
  both: { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 },
};

/** 키가 가리키는 다음 자리. 끝에서는 반대쪽으로 돈다. 상관없는 키면 null. */
export function moveIndex(
  key: string,
  { from, count, axis }: { from: number; count: number; axis: Axis },
): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const step = STEPS[axis][key];
  if (step === undefined) return null;
  return (from + step + count) % count;
}

const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

function initialOf(syllable: string): string | undefined {
  const offset = syllable.charCodeAt(0) - 0xac00;
  if (offset < 0 || offset > 11171) return undefined;
  return CHOSEONG[Math.floor(offset / 588)];
}

/**
 * 첫 글자로 옮기기. 지금 자리 다음부터 돌며 찾는다.
 * 첫 글자가 같거나, 누른 키가 한글 자음이면 첫 음절의 초성이 같은 항목이다.
 */
export function findByFirstChar(
  labels: readonly string[],
  from: number,
  key: string,
): number | null {
  if (key.length !== 1 || key === " ") return null;
  const wanted = key.toLocaleLowerCase();
  for (let step = 1; step <= labels.length; step += 1) {
    const index = (from + step) % labels.length;
    const first = labels[index]?.trim().charAt(0).toLocaleLowerCase();
    if (first && (first === wanted || initialOf(first) === wanted)) {
      return index;
    }
  }
  return null;
}

export type TreeRow = {
  id: string;
  depth: number;
  /** 자식이 없으면 undefined */
  expanded?: boolean;
};

export type TreeKeyResult =
  | { type: "focus"; index: number }
  | { type: "toggle"; id: string }
  | null;

/** 트리의 왼쪽/오른쪽. rows 는 지금 보이는 줄만 담는다. */
export function treeArrow(
  key: string,
  rows: readonly TreeRow[],
  from: number,
): TreeKeyResult {
  const row = rows[from];
  if (!row) return null;
  if (key === "ArrowRight") {
    if (row.expanded === false) return { type: "toggle", id: row.id };
    if (row.expanded) return { type: "focus", index: from + 1 };
  }
  if (key === "ArrowLeft") {
    if (row.expanded) return { type: "toggle", id: row.id };
    for (let index = from - 1; index >= 0; index -= 1) {
      const above = rows[index];
      if (above && above.depth < row.depth) return { type: "focus", index };
    }
  }
  return null;
}
