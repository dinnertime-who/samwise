/** 목록의 이름을 다루는 규칙. */

export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, "ko", { numeric: true });
}

/** 같은 이름이 있으면 뒤에 2부터 번호를 붙인다. */
export function freeName(base: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  let name = base;
  for (let next = 2; names.has(name); next += 1) name = `${base} ${next}`;
  return name;
}

/** 검색어가 이름에 들어 있는지. 빈 검색어는 모두 맞는다. */
export function matchesQuery(name: string, query: string): boolean {
  const wanted = query.trim().normalize().toLowerCase();
  return name.normalize().toLowerCase().includes(wanted);
}

/** 분류의 차례. `first`가 먼저 그 순서로 오고, 분류가 빈 것은 맨 끝이다. */
export function sortCategories(
  categories: Iterable<string>,
  first: readonly string[] = [],
): string[] {
  const rank = (category: string) => {
    if (category === "") return first.length + 1;
    const at = first.indexOf(category);
    return at < 0 ? first.length : at;
  };
  return [...new Set(categories)].sort(
    (a, b) => rank(a) - rank(b) || compareNames(a, b),
  );
}

/** 받침에 맞는 '로', '으로'. ㄹ 받침은 '로'다. 한글로 끝나지 않으면 '(으)로'다. */
export function towardParticle(word: string): string {
  const code = (word.codePointAt(word.length - 1) ?? 0) - 0xac00;
  if (code < 0 || code > 11171) return "(으)로";
  const final = code % 28;
  return final === 0 || final === 8 ? "로" : "으로";
}

/** 받침에 맞는 '을', '를'. 한글로 끝나지 않으면 둘 다 적는다. */
export function objectParticle(word: string): string {
  const code = (word.codePointAt(word.length - 1) ?? 0) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 === 0 ? "를" : "을";
}
