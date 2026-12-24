import { createInterface } from "node:readline";
import type { Browser } from "playwright-core";
import { type Message, type Request, requestSchema } from "./protocol";
import { selfCheck } from "./self-check";

let openBrowser: Browser | undefined;

function send(message: Message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function run(request: Request): Promise<Message> {
  switch (request.type) {
    case "selfCheck":
      return selfCheck((browser) => {
        openBrowser = browser;
      });
  }
}

const lines = createInterface({ input: process.stdin });

lines.on("line", async (line) => {
  try {
    send(await run(requestSchema.parse(JSON.parse(line))));
  } catch (error) {
    send({
      type: "failed",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

// 앱이 갑자기 꺼지면 표준 입력이 닫힌다. 남은 브라우저를 닫고 함께 끝낸다.
lines.on("close", async () => {
  await openBrowser?.close();
  process.exit(0);
});
