import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { get, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type DesignServer, startDesignServer } from "./server.ts";

let bundleDir: string;
let server: DesignServer;

beforeAll(async () => {
  bundleDir = await mkdtemp(join(tmpdir(), "samwise-design-"));
  await mkdir(join(bundleDir, "assets"));
  await writeFile(join(bundleDir, "index.html"), "<!doctype html>");
  await writeFile(join(bundleDir, "assets/main.js"), "");
  server = await startDesignServer({
    bundleDir,
    pages: {},
    fonts: [
      {
        family: "회사 글꼴",
        weightMin: 400,
        weightMax: 400,
        italic: false,
        fileName: "회사 글꼴.ttf",
        hash: "abc",
        bytes: new Uint8Array([1, 2, 3]),
      },
    ],
  });
});

afterAll(async () => {
  await server.close();
  await rm(bundleDir, { recursive: true, force: true });
});

function status(
  path: string,
  options: { host?: string; method?: string } = {},
): Promise<number | undefined> {
  const { port, host } = new URL(server.url);
  return new Promise((resolve, reject) => {
    const sent = request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: options.method ?? "GET",
        headers: { host: options.host ?? host },
      },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    sent.on("error", reject);
    sent.end();
  });
}

const tokenPath = () => new URL(server.url).pathname;

describe("설계 페이지 서버", () => {
  it("토큰이 든 주소에서 페이지, 번들, 명세, 글꼴을 내준다", async () => {
    const spec = await (await fetch(new URL("spec.json", server.url))).json();
    const font = await fetch(new URL(spec.fonts[0].url, server.url));
    expect(new Uint8Array(await font.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(await status(tokenPath())).toBe(200);
    expect(await status(`${tokenPath()}assets/main.js`)).toBe(200);
  });

  it("CSP를 준다", async () => {
    const csp = await new Promise<string | undefined>((resolve) => {
      get(server.url, (response) => {
        response.resume();
        resolve(String(response.headers["content-security-policy"]));
      });
    });
    expect(csp).toContain("default-src 'none'");
  });

  it("토큰이 없거나 틀리면 거절한다", async () => {
    expect(await status("/")).toBe(404);
    expect(await status("/spec.json")).toBe(404);
    expect(await status("/wrong/spec.json")).toBe(404);
    expect(await status(`${tokenPath().slice(0, -2)}/spec.json`)).toBe(404);
  });

  it("정해 둔 것 밖의 경로는 거절한다", async () => {
    expect(await status(`${tokenPath()}other`)).toBe(404);
    expect(await status(`${tokenPath()}../package.json`)).toBe(404);
    expect(await status(`${tokenPath()}assets/`)).toBe(404);
  });

  it("다른 Host나 읽기가 아닌 요청은 거절한다", async () => {
    const { port } = new URL(server.url);
    expect(await status(tokenPath(), { host: `localhost:${port}` })).toBe(404);
    expect(await status(tokenPath(), { host: "evil.example" })).toBe(404);
    expect(await status(tokenPath(), { method: "POST" })).toBe(404);
  });
});
