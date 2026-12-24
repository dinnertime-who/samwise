import type { Progress } from "../../../src/shared/inspection/index.ts";

/** 지금 기다리는 것을 바뀔 때마다, 그대로면 1초마다 알린다. */
export class Reporter {
  #current: Progress | null = null;
  readonly #send: (progress: Progress) => void;
  readonly #timer: NodeJS.Timeout;

  constructor(send: (progress: Progress) => void, everyMs = 1_000) {
    this.#send = send;
    this.#timer = setInterval(() => {
      if (this.#current) send(this.#current);
    }, everyMs);
  }

  report(progress: Omit<Progress, "since">): void {
    this.#current = { ...progress, since: Date.now() };
    this.#send(this.#current);
  }

  close(): void {
    clearInterval(this.#timer);
  }
}
