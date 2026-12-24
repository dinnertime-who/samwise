import { homeDir } from "@tauri-apps/api/path";

let home = "";

export async function loadHomeFolder(): Promise<void> {
  home = (await homeDir()).replace(/[\\/]$/, "");
}

/** 보여줄 때만 홈 폴더를 `~`로 줄인다. */
export function shortenPath(path: string): string {
  return home && (path === home || path.startsWith(`${home}/`))
    ? `~${path.slice(home.length)}`
    : path;
}
