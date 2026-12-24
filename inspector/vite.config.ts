import { defineConfig } from "vite";

export default defineConfig({
  build: {
    ssr: "inspector/src/main.ts",
    outDir: "src-tauri/resources/inspector",
    target: "node26",
    // playwright-core는 실행할 때 자기 파일을 찾으므로 묶지 않고 폴더째 넣는다.
    rolldownOptions: {
      external: ["playwright-core"],
      output: { entryFileNames: "main.mjs" },
    },
  },
  ssr: { noExternal: true, external: ["playwright-core"] },
});
