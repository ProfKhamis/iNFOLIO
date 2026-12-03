import "server-only";

import { desc, eq } from "drizzle-orm";
import { db, notebooks, users } from "@/db";

export async function getDatabaseUserId(authId: string): Promise<number | null> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, authId))
    .limit(1);

  return user?.id ?? null;
}

export async function getNotebooksForUser(authId: string) {
  const userId = await getDatabaseUserId(authId);
  if (userId === null) return [];

  return db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, userId))
    .orderBy(desc(notebooks.createdAt));
}
