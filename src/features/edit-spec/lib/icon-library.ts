import { type IconNodes, toIconNodes } from "../../../shared/ui-spec/index.ts";

export type LibraryIcon = { name: string; nodes: IconNodes };

/** `ArrowUpRight` → `arrow-up-right` */
export const kebabName = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-zA-Z])([0-9])/g, "$1-$2")
    .toLowerCase();

let loading: Promise<LibraryIcon[]> | null = null;

/** lucide의 모든 아이콘. 고르는 판을 열 때 한 번만 읽는다. */
export function loadIcons(): Promise<LibraryIcon[]> {
  loading ??= import("lucide").then(({ icons }) => {
    // 같은 아이콘을 `ArrowDownAZ`와 `ArrowDownAz`처럼 두 이름으로 내보내는 것이 있다.
    const found = new Map<string, LibraryIcon>();
    for (const [key, source] of Object.entries(icons)) {
      const name = kebabName(key);
      const nodes = toIconNodes(
        source as unknown as [string, Record<string, unknown>][],
      );
      if (nodes) found.set(name, { name, nodes });
    }
    return [...found.values()];
  });
  return loading;
}

/** 이름에 찾는 말이 모두 든 아이콘. 말로 시작하는 이름이 먼저다. */
export function searchIcons(
  icons: readonly LibraryIcon[],
  query: string,
): LibraryIcon[] {
  const words = query
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (words.length === 0) return [...icons];
  const [first] = words;
  return icons
    .filter(({ name }) => words.every((word) => name.includes(word)))
    .sort(
      (a, b) =>
        Number(b.name.startsWith(first)) - Number(a.name.startsWith(first)),
    );
}
