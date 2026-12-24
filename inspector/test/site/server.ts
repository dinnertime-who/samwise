/*
 * 검수를 확인하는 작은 로그인 사이트. 설계의 코드를 쓰지 않고 평범한 방법으로 짠다.
 *
 * `node inspector/test/site/server.ts`로 켜면 워크스페이스의 검수 주소(4310)에서 열린다.
 * 비밀번호는 환경 변수 `SAMWISE_TEST_PASSWORD`, 없으면 `DEFAULT_PASSWORD`다.
 */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { dashboardPage, loginPage, type SiteOptions } from "./pages.ts";

export type { SiteOptions };

export const SITE_PORT = 4310;
export const EMAIL = "demo@example.com";
export const DEFAULT_PASSWORD = "Test-pass 9&=!";

export interface Site {
  url: string;
  /** 로그인 요청으로 받은 비밀번호 */
  received: string[];
  /** 받은 요청의 경로 */
  requests: string[];
  close(): Promise<void>;
}

async function body(request: IncomingMessage): Promise<URLSearchParams> {
  let text = "";
  for await (const chunk of request) text += chunk;
  return new URLSearchParams(text);
}

interface Reply {
  status: number;
  headers?: Record<string, string>;
  text?: string;
}

interface Request {
  method: string;
  path: string;
  cookie: string;
  form(): Promise<URLSearchParams>;
}

async function reply(
  { method, path, cookie, form }: Request,
  options: SiteOptions,
  received: string[],
): Promise<Reply> {
  if (method === "POST" && path === "/api/login") {
    const sent = await form();
    received.push(sent.get("password") ?? "");
    const ok =
      sent.get("email") === EMAIL &&
      sent.get("password") === (options.password ?? DEFAULT_PASSWORD);
    return ok
      ? { status: 204, headers: { "Set-Cookie": "session=1; Path=/" } }
      : { status: 401 };
  }
  if (path === "/login") {
    const to = options.redirectLoginTo;
    return to
      ? { status: 302, headers: { Location: to } }
      : { status: 200, text: loginPage(options) };
  }
  if (path !== "/dashboard") return { status: 404 };
  return cookie.includes("session=1")
    ? { status: 200, text: dashboardPage() }
    : { status: 302, headers: { Location: "/login" } };
}

export async function startSite(options: SiteOptions = {}): Promise<Site> {
  const received: string[] = [];
  const requests: string[] = [];
  const server = createServer(async (request, response) => {
    if (options.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    }
    requests.push(request.url ?? "");
    const { status, headers, text } = await reply(
      {
        method: request.method ?? "GET",
        path: new URL(request.url ?? "/", "http://site").pathname,
        cookie: request.headers.cookie ?? "",
        form: () => body(request),
      },
      options,
      received,
    );
    response.writeHead(status, {
      "Content-Type": "text/html; charset=utf-8",
      ...headers,
    });
    response.end(text);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "EADDRINUSE"
          ? new Error(
              `포트 ${options.port}를 이미 쓰고 있습니다. 그 프로그램을 끝낸 뒤 다시 켜세요.`,
            )
          : error,
      );
    });
    server.listen(options.port ?? 0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${port}`,
    received,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const site = await startSite({
    port: SITE_PORT,
    password: process.env.SAMWISE_TEST_PASSWORD,
  });
  console.log(`${site.url}/login (${EMAIL})`);
}
