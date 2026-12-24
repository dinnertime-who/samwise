import { z } from "zod";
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

const boxShape = {
  width: sizeSchema,
  height: sizeSchema,
  padding: paddingSchema,
  background: colorSchema.nullable(),
  border: borderSchema.nullable(),
  radius: z.number().min(0),
  shadow: shadowSchema.nullable(),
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
  direction: z.enum(["vertical", "horizontal"]),
  gap: z.number().min(0),
  align: z.enum(["start", "center", "end", "stretch"]),
  justify: z.enum(["start", "center", "end", "space-between"]),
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
  width: sizeSchema.nullable(),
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
export type ContainerElement = ElementOfType<"Container">;
export type ComponentRefElement = ElementOfType<"Component">;
export type Override = z.infer<typeof overrideSchema>;
export type OverrideField = keyof Override;
export type Spec = z.infer<typeof specSchema>;
