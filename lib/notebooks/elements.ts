import { z } from "zod";

export const AIContentDataSchema = z.object({
  content: z.string().max(20_000),
  language: z.string().max(40).optional(),
  color: z.string().regex(/^#[\da-f]{6}$/i).optional(),
});
export const AIListDataSchema = z.object({
  items: z.array(z.string().max(2_000)).min(1).max(100),
  checked: z.array(z.boolean()).max(100).optional(),
});
export const AITableDataSchema = z.object({
  rows: z.array(z.array(z.string().max(2_000)).min(1).max(20)).min(1).max(20),
});

export const AIElementDataSchema = z.union([
  AIContentDataSchema,
  AIListDataSchema,
  AITableDataSchema,
]);

const positionedElementSchema = {
  pageId: z.string().min(1).max(80),
  x: z.number().int().min(0).max(99).optional(),
  y: z.number().int().min(0).max(99).optional(),
  width: z.number().int().min(1).max(100).optional(),
  height: z.number().int().min(1).max(100).optional(),
};

export const AddElementToolSchema = z.discriminatedUnion("kind", [
  z.object({ ...positionedElementSchema, kind: z.literal("text"), data: AIContentDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("sticky"), data: AIContentDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("code"), data: AIContentDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("equation"), data: AIContentDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("list"), data: AIListDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("ordered-list"), data: AIListDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("checklist"), data: AIListDataSchema }),
  z.object({ ...positionedElementSchema, kind: z.literal("table"), data: AITableDataSchema }),
]);

export const UpdateElementToolSchema = z.object({
  pageId: z.string().min(1).max(80),
  elementId: z.string().min(1).max(80),
  data: AIElementDataSchema,
});

export const CreatePageToolSchema = z.object({
  template: z.string().min(1).max(80).optional(),
});

export type AIElementKind =
  | "text"
  | "sticky"
  | "code"
  | "equation"
  | "list"
  | "ordered-list"
  | "checklist"
  | "table";
export type AIElementData = z.infer<typeof AIElementDataSchema>;
export type NotebookElement = {
  id: string;
  kind: AIElementKind | "shape" | "image" | "file" | "link" | "stroke";
  x: number;
  y: number;
  width: number;
  height: number;
  data: Record<string, unknown>;
};
export type NotebookPage = {
  id: string;
  template: string;
  elements: NotebookElement[];
};
