import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** 검수기가 제공하는 설계 페이지. 편집 화면의 코드와 앱의 CSS는 들어가지 않는다. */
export default defineConfig({
  root: resolve("../src/app/design-page"),
  // 토큰이 든 주소 아래에서 열리므로 자기 파일을 상대 주소로 찾는다.
  base: "./",
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: resolve("../src-tauri/resources/inspector/design-page"),
    emptyOutDir: true,
    modulePreload: false,
    // 파일을 주소 안에 넣으면 설계 페이지의 CSP에 걸린다.
    assetsInlineLimit: 0,
  },
});
