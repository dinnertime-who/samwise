/* 확인받은 출처를 벗어나는 이동, 새 창, 브라우저 확인 창을 지켜본다. */
import type { BrowserContext, Page } from "playwright-core";
import type { ActionFailureReason } from "../../../src/shared/inspection/index.ts";
import type { Secrets } from "./secrets.ts";
import { Stop } from "./stop.ts";

export class Watch {
  #seen: ActionFailureReason | null = null;
  readonly #page: Page;
  readonly #origins: ReadonlySet<string>;
  readonly #secrets: Secrets;

  constructor(
    context: BrowserContext,
    page: Page,
    origins: ReadonlySet<string>,
    secrets: Secrets,
  ) {
    this.#page = page;
    this.#origins = origins;
    this.#secrets = secrets;
    // 리디렉션도 요청마다 오므로, 거쳐 간 출처까지 본다.
    page.on("request", (request) => {
      if (!request.isNavigationRequest()) return;
      if (request.frame() !== page.mainFrame()) return;
      if (!this.allows(request.url())) this.#see(this.#other(request.url()));
    });
    context.on("page", (opened) => {
      if (opened === page) return;
      this.#see({ kind: "newTab" });
      opened.close().catch(() => {});
    });
    context.on("dialog", (dialog) => {
      this.#see({ kind: "dialog" });
      dialog.dismiss().catch(() => {});
    });
  }

  #see(reason: ActionFailureReason): void {
    this.#seen ??= reason;
  }

  #other(url: string): ActionFailureReason {
    return { kind: "otherOrigin", url: this.address(url) };
  }

  allows(url: string): boolean {
    return URL.canParse(url) && this.#origins.has(new URL(url).origin);
  }

  /** 기록할 주소. `?`와 `#` 뒤에는 입력한 값이 있을 수 있어 뺀다. */
  address(url: string): string {
    if (!URL.canParse(url)) return "";
    const { protocol, host, pathname } = new URL(url);
    return this.#secrets.redact(`${protocol}//${host}${pathname}`);
  }

  /** 그동안 본 것이 있거나 지금 다른 출처에 있으면 멈춘다. */
  check(): void {
    if (this.#seen) throw new Stop(this.#seen);
    const url = this.#page.url();
    // 열지 못한 화면과 빈 화면의 주소는 출처가 아니다.
    if (/^https?:/.test(url) && !this.allows(url)) {
      throw new Stop(this.#other(url));
    }
  }

  /** 다른 출처로 옮긴 요소에는 행동하지 않는다. */
  checkOrigin(origin: string): void {
    this.check();
    if (!this.#origins.has(origin)) throw new Stop(this.#other(origin));
  }
}
