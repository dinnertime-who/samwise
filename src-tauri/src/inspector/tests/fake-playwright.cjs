// `playwright-core install`의 출력과 파일을 흉내 낸다. 어떻게 움직일지는 받는 폴더 옆의 `mode`
// 파일로 고른다.
const fs = require("node:fs");
const path = require("node:path");

const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH;
const mode = fs.readFileSync(path.join(browsers, "mode"), "utf8");
const target = path.join(browsers, "chromium_headless_shell-7");
const download = fs.mkdtempSync(
  path.join(process.env.TMPDIR, "playwright-download-"),
);

fs.mkdirSync(path.join(browsers, "lock"));
process.on("exit", () => fs.rmdirSync(path.join(browsers, "lock")));
fs.writeFileSync(path.join(browsers, "pid"), String(process.pid));

console.log("Downloading Chrome Headless Shell 1.0 (playwright x v7) from url");
console.log("|        |   0% of 2 MiB");
// 다음 10% 줄이 오기 전에 받은 크기.
fs.writeFileSync(path.join(download, "shell.zip"), Buffer.alloc(100_000));
fs.mkdirSync(target, { recursive: true });

if (mode === "hang") {
  setInterval(() => {}, 1000);
} else if (mode === "fail") {
  console.error("Error: Failed to download Chrome, caused by");
  console.error("Error: Download failed: server closed connection.");
  console.error("    at somewhere");
  process.exitCode = 1;
} else {
  setTimeout(() => {
    console.log("|■■■■■■■■| 100% of 2 MiB");
    fs.writeFileSync(path.join(target, "INSTALLATION_COMPLETE"), "");
  }, 300);
}
