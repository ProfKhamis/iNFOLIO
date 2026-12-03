import { index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  authId: text("auth_id").unique(),
  name: text("name"),
  email: text("email").notNull().unique(),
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

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Notebook = typeof notebooks.$inferSelect;
