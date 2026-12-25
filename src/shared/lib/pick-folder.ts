import { chooseFolder } from "../api";
import { DEBUG } from "./debug";

const queued: (string | null)[] = [];

/** 개발용. 고르기 창은 자동으로 조작할 수 없어 다음에 고른 것으로 삼을 폴더를 넣는다. */
export function queueFolder(path: string | null): void {
  queued.push(path);
}

let picking = false;

/** 고르기 창은 한 번에 하나만 띄운다. 떠 있는 동안 또 부르면 고르지 않은 것으로 친다. */
export async function pickFolder(
  title: string,
  start?: string,
): Promise<string | null> {
  const next = DEBUG ? queued.shift() : undefined;
  if (next !== undefined) return next;
  if (picking) return null;
  picking = true;
  try {
    return await chooseFolder(title, start);
  } finally {
    picking = false;
  }
}
