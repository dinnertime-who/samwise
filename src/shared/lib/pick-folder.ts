import { chooseFolder } from "../api";
import { DEBUG } from "./debug";

const queued: (string | null)[] = [];

/** 개발용. 폴더 고르기 창은 자동으로 조작할 수 없어 다음에 고른 것으로 삼을 값을 넣는다. */
export function queueFolder(path: string | null): void {
  queued.push(path);
}

export async function pickFolder(title: string): Promise<string | null> {
  const next = DEBUG ? queued.shift() : undefined;
  return next === undefined ? chooseFolder(title) : next;
}
