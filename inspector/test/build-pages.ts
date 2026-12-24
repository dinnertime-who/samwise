/* 검사할 설계 페이지, 앱의 CSS가 있는 화면, 검수기 묶음을 임시 폴더에 만든다. */
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import type { TestProject } from "vitest/node";

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

declare module "vitest" {
  export interface ProvidedContext {
    designBundle: string;
    appBundle: string;
    /** Rust가 실행하는 것과 같은 검수기 묶음 */
    inspectorMain: string;
  }
}

export default async function setup(project: TestProject) {
  const folder = await mkdtemp(join(tmpdir(), "samwise-pages-"));
  const inspector = join(folder, "inspector");
  const designBundle = join(inspector, "design-page");
  const appBundle = join(folder, "app");
  await build({
    configFile: resolve("../design-page.vite.config.ts"),
    logLevel: "error",
    build: { outDir: designBundle },
  });
  await build({
    configFile: false,
    root: resolve("./app-host"),
    base: "./",
    logLevel: "error",
    publicDir: false,
    plugins: [react(), tailwindcss()],
    build: { outDir: appBundle },
  });
  await build({
    configFile: resolve("../vite.config.ts"),
    logLevel: "error",
    build: { outDir: inspector, emptyOutDir: false },
  });
  await mkdir(join(inspector, "node_modules"));
  await symlink(
    resolve("../../node_modules/playwright-core"),
    join(inspector, "node_modules/playwright-core"),
  );
  project.provide("inspectorMain", join(inspector, "main.mjs"));
  project.provide("designBundle", designBundle);
  project.provide("appBundle", appBundle);
  return () => rm(folder, { recursive: true, force: true });
}
