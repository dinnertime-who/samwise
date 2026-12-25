import { z } from "zod";
import { iconNodesSchema } from "./icon-nodes.ts";
import {
  borderSchema,
  colorSchema,
  elementKeySchema,
  fontFamilySchema,
  idSchema,
  overridePathSchema,
  paddingSchema,
  shadowSchema,
  sizeSchema,
} from "./primitives.ts";

const paintShape = {
  background: colorSchema.nullable(),
  border: borderSchema.nullable(),
  shadow: shadowSchema.nullable(),
};

/** 부모 안의 자리. 자유 배치 부모의 자식이거나 `absolute`일 때만 쓴다. */
const positionShape = {
  x: z.number(),
  y: z.number(),
  /** 쌓는 부모의 차례에서 빠져 x, y에 놓인다 */
  absolute: z.boolean(),
};

/** 놓은 컴포넌트를 뺀 모든 요소에 있는 값 */
const baseShape = {
  width: sizeSchema,
  height: sizeSchema,
  ...positionShape,
  /** 시계 방향의 각도 */
  rotation: z.number(),
  opacity: z.number().min(0).max(1),
};

const boxShape = {
  ...baseShape,
  padding: paddingSchema,
  ...paintShape,
  radius: z.number().min(0),
};

const textShape = {
  fontFamily: fontFamilySchema,
  fontSize: z.number().positive(),
  fontWeight: z.number().min(1).max(1000),
  color: colorSchema,
  lineHeight: z.number().positive(),
  letterSpacing: z.number(),
  underline: z.boolean(),
  textAlign: z.enum(["left", "center", "right"]),
  overflow: z.enum(["wrap", "ellipsis", "clip"]),
};

export const inputTypeSchema = z.enum(["text", "email", "password"]);

export const containerPropsSchema = z.strictObject({
  ...boxShape,
  /** none은 자식을 저마다의 x, y에 놓는다 */
  direction: z.enum(["none", "vertical", "horizontal"]),
  gap: z.number().min(0),
  align: z.enum(["start", "center", "end"]),
  justify: z.enum(["start", "center", "end", "space-between"]),
  /** 밖으로 나간 자식을 자른다 */
  clip: z.boolean(),
});

export const rectanglePropsSchema = z.strictObject({
  ...baseShape,
  ...paintShape,
  radius: z.number().min(0),
});

export const ellipsePropsSchema = z.strictObject({
  ...baseShape,
  ...paintShape,
});

export const linePropsSchema = z.strictObject({
  ...baseShape,
  color: colorSchema,
  thickness: z.number().min(0),
  style: z.enum(["solid", "dashed"]),
  /** 왼쪽 아래에서 오른쪽 위로 긋는다 */
  flip: z.boolean(),
});

export const iconPropsSchema = z.strictObject({
  ...baseShape,
  name: z.string(),
  nodes: iconNodesSchema,
  color: colorSchema,
  strokeWidth: z.number().min(0),
});

export const textPropsSchema = z.strictObject({
  ...boxShape,
  ...textShape,
  text: z.string(),
});

export const buttonPropsSchema = textPropsSchema;

export const inputPropsSchema = z.strictObject({
  ...boxShape,
  ...textShape,
  label: z.string(),
  placeholder: z.string(),
  placeholderColor: colorSchema,
  inputType: inputTypeSchema,
});

export const overrideSchema = z.strictObject({
  text: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  inputType: inputTypeSchema.optional(),
});

export const componentPropsSchema = z.strictObject({
  componentId: idSchema,
  /** null이면 원본의 크기 */
  width: sizeSchema.nullable(),
  height: sizeSchema.nullable(),
  ...positionShape,
  overrides: z.record(overridePathSchema, overrideSchema),
});

const childrenSchema = z.array(elementKeySchema);
const noChildrenSchema = z.tuple([]);

export const elementSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("Container"),
    props: containerPropsSchema,
    children: childrenSchema,
  }),
  z.strictObject({
    type: z.literal("Text"),
    props: textPropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Button"),
    props: buttonPropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Input"),
    props: inputPropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Rectangle"),
    props: rectanglePropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Ellipse"),
    props: ellipsePropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Line"),
    props: linePropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Icon"),
    props: iconPropsSchema,
    children: noChildrenSchema,
  }),
  z.strictObject({
    type: z.literal("Component"),
    props: componentPropsSchema,
    children: childrenSchema,
  }),
]);

export const specSchema = z.strictObject({
  root: elementKeySchema,
  elements: z.record(elementKeySchema, elementSchema),
});

export type SpecElement = z.infer<typeof elementSchema>;
export type ElementType = SpecElement["type"];
export type BaseElementType = Exclude<ElementType, "Component">;
export type ElementOfType<T extends ElementType> = Extract<
  SpecElement,
  { type: T }
>;
export type BaseElement = ElementOfType<BaseElementType>;
/** 글자를 담는 요소 */
export type TextualElement = ElementOfType<"Text" | "Button" | "Input">;
/** 바탕과 테두리를 칠하는 요소 */
export type PaintedElement = Exclude<BaseElement, { type: "Line" | "Icon" }>;
export type ContainerElement = ElementOfType<"Container">;
export type ComponentRefElement = ElementOfType<"Component">;
export type Override = z.infer<typeof overrideSchema>;
export type OverrideField = keyof Override;
export type Spec = z.infer<typeof specSchema>;

export const isTextual = (element: BaseElement): element is TextualElement =>
  "fontFamily" in element.props;

export const isPainted = (element: BaseElement): element is PaintedElement =>
  "background" in element.props;
