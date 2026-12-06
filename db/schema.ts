import { index, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  authId: text("auth_id").unique(),
  name: text("name"),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const agentBrowserContexts = pgTable("agent_browser_contexts", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  contextId: text("browserbase_context_id").notNull().unique(),
  sessionId: text("browserbase_session_id"),
  lastActivityAt: timestamp("last_activity_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notebooks = pgTable("notebooks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  template: text("template").notNull(),
  coverUrl: text("cover_url"),
  coverKey: text("cover_key"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("notebooks_user_id_created_at_idx").on(table.userId, table.createdAt),
]);

export const notebookPages = pgTable("notebook_pages", {
  id: text("id").primaryKey(),
  notebookId: integer("notebook_id")
    .notNull()
    .references(() => notebooks.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  template: text("template").notNull(),
}, (table) => [
  index("notebook_pages_notebook_id_position_idx").on(table.notebookId, table.position),
]);

export const pageElements = pgTable("page_elements", {
  id: text("id").primaryKey(),
  pageId: text("page_id")
    .notNull()
    .references(() => notebookPages.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  kind: text("kind").notNull(),
  x: integer("x").notNull(),
  y: integer("y").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
}, (table) => [
  index("page_elements_page_id_position_idx").on(table.pageId, table.position),
]);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Notebook = typeof notebooks.$inferSelect;
export type NotebookPage = typeof notebookPages.$inferSelect;
export type PageElement = typeof pageElements.$inferSelect;
