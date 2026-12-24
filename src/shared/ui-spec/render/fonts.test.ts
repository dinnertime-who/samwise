import { beforeEach, expect, test } from "vitest";
import { type FontFile, registerFonts } from "./fonts.ts";

const added = new Set<FakeFace>();
/** 주소마다 불러오기를 끝내거나 실패시키는 함수 */
const loads = new Map<string, { resolve(): void; reject(): void }>();

class FakeFace {
  family: string;
  source: string;
  descriptors: FontFaceDescriptors;

  constructor(
    family: string,
    source: string,
    descriptors: FontFaceDescriptors,
  ) {
    this.family = family;
    this.source = source;
    this.descriptors = descriptors;
  }

  load() {
    return new Promise<void>((resolve, reject) => {
      loads.set(this.source, { resolve, reject });
    });
  }
}

const environment = {
  fonts: added,
  FontFace: FakeFace,
} as unknown as Parameters<typeof registerFonts>[1];

const font = (family: string, weights = [400, 400]): FontFile => ({
  family,
  weightMin: weights[0],
  weightMax: weights[1],
  italic: false,
  fileName: `${family}.woff2`,
  hash: "0",
  url: family,
});

const families = () => [...added].map((face) => face.family);
const finish = (family: string) => loads.get(`url("${family}")`)?.resolve();
const fail = (family: string) => loads.get(`url("${family}")`)?.reject();

beforeEach(async () => {
  await registerFonts([], environment);
  added.clear();
  loads.clear();
});

test("다시 부르면 앞서 등록한 글꼴을 빼고 바꾼다", async () => {
  const first = registerFonts([font("a")], environment);
  finish("a");
  await first;

  const second = registerFonts([font("b")], environment);
  finish("b");
  await second;

  expect(families()).toEqual(["b"]);
});

test("불러오는 도중에 다시 불려도 이전 글꼴이 남지 않는다", async () => {
  const first = registerFonts([font("a")], environment);
  const second = registerFonts([font("b")], environment);
  finish("b");
  await second;
  finish("a");
  await first;

  expect(families()).toEqual(["b"]);
});

test("불러오지 못한 글꼴은 빼고 파일 이름을 돌려준다", async () => {
  const result = registerFonts([font("a"), font("b")], environment);
  finish("a");
  fail("b");

  expect(await result).toEqual({ failed: ["b.woff2"] });
  expect(families()).toEqual(["a"]);
});

test("가변 글꼴의 굵기는 범위로 등록한다", async () => {
  const result = registerFonts([font("a", [100, 900])], environment);
  finish("a");
  await result;

  expect([...added][0].descriptors.weight).toBe("100 900");
});
