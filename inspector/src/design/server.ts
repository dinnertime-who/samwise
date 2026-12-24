import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, relative, sep } from "node:path";
import type { DesignSpec } from "../../../src/shared/inspection/index.ts";
import type { FontFile } from "../../../src/shared/ui-spec/render/fonts.ts";

/** 외부로 요청이 나가지 않게, 자기 주소의 파일만 읽는다. */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  // 그리는 틀이 그림자 영역 안에 <style>을 넣는다.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** 고정한 글꼴 하나. 주소는 서버가 정한다. */
export type SnapshotFont = Omit<FontFile, "url"> & { bytes: Uint8Array };

export interface DesignServerOptions {
  /** 설계 페이지 번들이 있는 폴더 */
  bundleDir: string;
  pages: DesignSpec["pages"];
  fonts: SnapshotFont[];
}

export interface DesignServer {
  /** 설계 페이지의 주소. 토큰이 들어 있다 */
  url: string;
  close(): Promise<void>;
}

interface Resource {
  type: string;
  body: Uint8Array;
}

function resource(name: string, body: Uint8Array): Resource {
  const type = CONTENT_TYPES[extname(name).toLowerCase()];
  return { type: type ?? "application/octet-stream", body };
}

/** 내줄 수 있는 것의 전부. 토큰 뒤의 경로로 찾는다. */
async function resources({
  bundleDir,
  pages,
  fonts,
}: DesignServerOptions): Promise<Map<string, Resource>> {
  const found = new Map<string, Resource>();
  const entries = await readdir(bundleDir, {
    recursive: true,
    withFileTypes: true,
  });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(bundleDir, path).split(sep).join("/");
    found.set(`/${name}`, resource(name, await readFile(path)));
  }
  const index = found.get("/index.html");
  if (!index) throw new Error(`설계 페이지 번들이 없습니다: ${bundleDir}`);
  found.set("/", index);

  const listed = fonts.map(({ bytes, ...font }) => {
    const path = `fonts/${encodeURIComponent(font.fileName)}`;
    found.set(`/${path}`, resource(font.fileName, bytes));
    return { ...font, url: `${path}?v=${font.hash}` };
  });
  const spec: DesignSpec = { pages, fonts: listed };
  found.set("/spec.json", resource(".json", Buffer.from(JSON.stringify(spec))));
  return found;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/** 요청 경로가 `/<토큰>/…`이면 토큰 뒤의 경로를 돌려준다. */
function pathAfterToken(url: string, token: Buffer): string | null {
  const [path = ""] = url.split("?");
  const slash = path.indexOf("/", 1);
  if (slash < 0) return null;
  // 길이가 같은 해시를 비교해 걸린 시간으로 토큰을 알 수 없게 한다.
  if (!timingSafeEqual(digest(path.slice(1, slash)), token)) return null;
  return path.slice(slash);
}

/** 설계 페이지를 `127.0.0.1`의 임의 포트에서 제공한다. 내용은 시작할 때 고정한다. */
export async function startDesignServer(
  options: DesignServerOptions,
): Promise<DesignServer> {
  const served = await resources(options);
  const secret = randomBytes(32).toString("base64url");
  const token = digest(secret);
  let host = "";

  const find = ({ method, headers, url = "" }: IncomingMessage) => {
    // 다른 이름으로 들어온 요청은 거절한다. DNS를 바꿔 치는 공격을 막는다.
    if (method !== "GET" || headers.host !== host) return undefined;
    const path = pathAfterToken(url, token);
    return path === null ? undefined : served.get(path);
  };

  const server = createServer((request, response) => {
    const found = find(request);
    if (!found) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": found.type,
      "Content-Security-Policy": CSP,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(found.body);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url: `http://${host}/${secret}/`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
