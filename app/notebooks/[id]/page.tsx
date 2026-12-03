import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { NotebookWorkspace } from "@/components/notebook-workspace";
import { db, notebooks } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getDatabaseUserId } from "@/lib/notebooks";

type NotebookWorkspacePageProps = {
  params: Promise<{ id: string }>;
};

function parseNotebookId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export default async function NotebookWorkspacePage({
  params,
}: NotebookWorkspacePageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const notebookId = parseNotebookId((await params).id);
  if (notebookId === null) notFound();

  const userId = await getDatabaseUserId(user.id);
  if (userId === null) notFound();

  const [notebook] = await db
    .select({
      id: notebooks.id,
      name: notebooks.name,
      template: notebooks.template,
    })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .limit(1);

  if (!notebook) notFound();

  return <NotebookWorkspace notebook={notebook} />;
}
