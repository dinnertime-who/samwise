import { z } from "zod";

const SEGMENT = "[a-z0-9]{1,64}";

export const ID_PATTERN = new RegExp(`^${SEGMENT}$`);
const PATH_PATTERN = new RegExp(`^${SEGMENT}(/${SEGMENT})*$`);
const OVERRIDE_PATH_PATTERN = new RegExp(`^(${SEGMENT}(/${SEGMENT})*)?$`);

export const idSchema = z
  .string()
  .regex(ID_PATTERN, "영문 소문자와 숫자 1~64자여야 합니다");
export const elementKeySchema = idSchema;
export const elementPathSchema = z
  .string()
  .regex(PATH_PATTERN, "요소 키를 /로 이은 값이어야 합니다");
export const overridePathSchema = z
  .string()
  .regex(
    OVERRIDE_PATH_PATTERN,
    "요소 키를 /로 이은 값이거나 빈 글자여야 합니다",
  );

export const colorSchema = z
  .string()
  .regex(
    /^#[0-9a-f]{6}([0-9a-f]{2})?$/,
    "색은 #rrggbb나 #rrggbbaa 형식의 소문자여야 합니다",
  );

/** 따옴표, 괄호, 구분 기호를 막아 외부 주소와 CSS를 끼워 넣지 못하게 한다. */
export const fontFamilySchema = z
  .string()
  .regex(
    /^[\p{L}\p{N} _-]+$/u,
    "글꼴 이름에는 글자, 숫자, 공백, -, _만 쓸 수 있습니다",
  );

const nonNegative = z.number().min(0);

export const sizeSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("hug") }),
  z.strictObject({ mode: z.literal("fill") }),
  z.strictObject({ mode: z.literal("fixed"), value: nonNegative }),
]);

export const paddingSchema = z.strictObject({
  top: nonNegative,
  right: nonNegative,
  bottom: nonNegative,
  left: nonNegative,
});

export const borderSchema = z.strictObject({
  width: nonNegative,
  color: colorSchema,
  style: z.enum(["solid", "dashed"]),
});

export const shadowSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  blur: nonNegative,
  spread: z.number(),
  color: colorSchema,
});

export const positionSchema = z.strictObject({ x: z.number(), y: z.number() });

export const viewportSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export type Id = z.infer<typeof idSchema>;
export type ElementKey = string;
export type ElementPath = string;
export type Color = string;
export type Size = z.infer<typeof sizeSchema>;
export type Position = z.infer<typeof positionSchema>;
export type Viewport = z.infer<typeof viewportSchema>;
