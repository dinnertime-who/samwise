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

/** 보여줄 경로를 잇는다. 실제 폴더는 Rust가 만든다. */
export function joinPath(folder: string, name: string): string {
  const separator = folder.includes("\\") ? "\\" : "/";
  return folder.endsWith(separator) ? folder + name : folder + separator + name;
}
