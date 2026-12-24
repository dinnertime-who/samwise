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
  // 받는 프로세스의 원인 뒤에, 설치를 그만둔 이유가 표준 출력에 온다.
  console.error("Error: connect ECONNREFUSED 127.0.0.1:1");
  console.error("    at somewhere");
  console.log("Failed to install browsers");
  console.log("Error: Download failure, code=1");
  process.exitCode = 1;
} else if (mode === "denied") {
  console.log("Failed to install browsers");
  console.log("Error: EACCES: permission denied, mkdir 'browsers'");
  process.exitCode = 1;
} else {
  setTimeout(() => {
    console.log("|■■■■■■■■| 100% of 2 MiB");
    fs.writeFileSync(path.join(target, "INSTALLATION_COMPLETE"), "");
  }, 300);
}
