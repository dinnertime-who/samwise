import { defineConfig } from "vitest/config";

/** 실제 브라우저(Chromium)가 필요한 테스트 */
export default defineConfig({
  test: {
    root: new URL("..", import.meta.url).pathname,
    include: ["inspector/test/**/*.browser.test.ts"],
    globalSetup: "inspector/test/build-pages.ts",
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
