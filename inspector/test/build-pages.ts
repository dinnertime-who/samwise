/* 검사할 설계 페이지와, 앱의 CSS가 있는 화면을 임시 폴더에 만든다. */
import { mkdtemp, rm } from "node:fs/promises";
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
  }
}

export default async function setup(project: TestProject) {
  const folder = await mkdtemp(join(tmpdir(), "samwise-pages-"));
  const designBundle = join(folder, "design");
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
  project.provide("designBundle", designBundle);
  project.provide("appBundle", appBundle);
  return () => rm(folder, { recursive: true, force: true });
}
