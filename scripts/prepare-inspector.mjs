// 검수기 실행에 필요한 Node 실행 파일과 playwright-core를 Tauri가 포장할 자리에 둔다.
import { execFileSync } from "node:child_process";
import { constants, cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const triple = execFileSync("rustc", ["--print", "host-tuple"])
  .toString()
  .trim();

if (process.platform === "darwin") {
  const linked = execFileSync("otool", ["-L", process.execPath])
    .toString()
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line && !/^(\/usr\/lib|\/System)\//.test(line));
  if (linked.length > 0) {
    throw new Error(
      `이 Node는 다른 기기에서 실행되지 않습니다. nodejs.org에서 받은 Node를 쓰세요.\n${linked.join("\n")}`,
    );
  }
}

const copy = (from, to) => {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, {
    recursive: true,
    dereference: true,
    mode: constants.COPYFILE_FICLONE,
  });
};

const extension = process.platform === "win32" ? ".exe" : "";
copy(
  process.execPath,
  join(root, `src-tauri/binaries/inspector-node-${triple}${extension}`),
);
copy(
  join(root, "node_modules/playwright-core"),
  join(root, "src-tauri/resources/inspector/node_modules/playwright-core"),
);
