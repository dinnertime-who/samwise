import { z } from "zod";
import { specSchema } from "./elements.ts";
import { normalizeInspectionUrl } from "./inspection-url.ts";
import {
  elementKeySchema,
  elementPathSchema,
  idSchema,
  positionSchema,
  viewportSchema,
} from "./primitives.ts";

export const CURRENT_FORMAT_VERSION = 1;

const header = {
  formatVersion: z.literal(CURRENT_FORMAT_VERSION),
  id: idSchema,
  name: z.string(),
};

const inspectionUrlSchema = z
  .string()
  .refine(
    (value) => normalizeInspectionUrl(value).ok,
    "검수 주소는 ?, #, 아이디와 비밀번호가 없는 http(s) 주소여야 합니다",
  );

const elementNamesSchema = z.record(elementKeySchema, z.string());

export const elementMarkSchema = z.enum([
  "dynamicText",
  "dynamicList",
  "excluded",
]);

export const elementSettingSchema = z.strictObject({
  selector: z.string().optional(),
  mark: elementMarkSchema.optional(),
});

const targetSchema = elementPathSchema.nullable();

export const fillValueSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), text: z.string() }),
  z.strictObject({ type: z.literal("accountName") }),
  z.strictObject({ type: z.literal("accountPassword") }),
]);

export const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("click"), target: targetSchema }),
  z.strictObject({
    type: z.literal("fill"),
    target: targetSchema,
    value: fillValueSchema.nullable(),
  }),
]);

export const expectationSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("path"), path: z.string() }),
  z.strictObject({ type: z.literal("visible"), target: targetSchema }),
  z.strictObject({
    type: z.literal("text"),
    target: targetSchema,
    text: z.string(),
  }),
]);

export const stepSchema = z.strictObject({
  id: idSchema,
  pageId: idSchema,
  expectations: z.array(expectationSchema),
  position: positionSchema,
});

export const connectionSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  actions: z.array(actionSchema),
});

export const documentSchemas = {
  workspace: z.strictObject({ ...header }),
  project: z.strictObject({
    ...header,
    inspectionUrl: inspectionUrlSchema.optional(),
  }),
  component: z.strictObject({
    ...header,
    category: z.string(),
    spec: specSchema,
    elementNames: elementNamesSchema,
  }),
  page: z.strictObject({
    ...header,
    category: z.string(),
    path: z.string(),
    spec: specSchema,
    elementNames: elementNamesSchema,
    elementSettings: z.record(elementPathSchema, elementSettingSchema),
    position: positionSchema,
  }),
  role: z.strictObject({
    ...header,
    accountName: z.string(),
    loginScenarioId: idSchema.optional(),
  }),
  scenario: z.strictObject({
    ...header,
    startStepId: idSchema.nullable(),
    roleId: idSchema.optional(),
    startLoggedIn: z.boolean(),
    inspectionUrl: inspectionUrlSchema.optional(),
    viewport: viewportSchema,
    steps: z.array(stepSchema),
    connections: z.array(connectionSchema),
  }),
};

export type DocumentKind = keyof typeof documentSchemas;
export type DocumentOfKind<K extends DocumentKind> = z.infer<
  (typeof documentSchemas)[K]
>;
export type AnyDocument = DocumentOfKind<DocumentKind>;
export type WorkspaceDocument = DocumentOfKind<"workspace">;
export type ProjectDocument = DocumentOfKind<"project">;
export type ComponentDocument = DocumentOfKind<"component">;
export type PageDocument = DocumentOfKind<"page">;
export type RoleDocument = DocumentOfKind<"role">;
export type ScenarioDocument = DocumentOfKind<"scenario">;
export type ElementMark = z.infer<typeof elementMarkSchema>;
export type ElementSetting = z.infer<typeof elementSettingSchema>;
export type FillValue = z.infer<typeof fillValueSchema>;
export type Action = z.infer<typeof actionSchema>;
export type Expectation = z.infer<typeof expectationSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Connection = z.infer<typeof connectionSchema>;
