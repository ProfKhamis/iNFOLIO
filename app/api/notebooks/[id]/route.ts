import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, notebooks } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { authErrorResponse, isSameOriginRequest, readJsonBody } from "@/lib/auth-request";
import { deleteNotebookCover } from "@/lib/notebook-storage";
import { getDatabaseUserId } from "@/lib/notebooks";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseNotebookId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const id = parseNotebookId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to rename this notebook." }, { status: 401 });
    }

    const userId = await getDatabaseUserId(user.id);
    if (userId === null) {
      return NextResponse.json({ error: "Your account profile is not ready." }, { status: 409 });
    }

    const body = await readJsonBody(request);
    if (!isRecord(body) || typeof body.name !== "string") {
      return NextResponse.json({ error: "Enter a valid notebook name." }, { status: 400 });
    }

    const name = body.name.trim();
    if (!name || name.length > 80) {
      return NextResponse.json(
        { error: "Enter a notebook name between 1 and 80 characters." },
        { status: 400 },
      );
    }

    const [notebook] = await db
      .update(notebooks)
      .set({ name })
      .where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)))
      .returning({ id: notebooks.id, name: notebooks.name });

    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    return NextResponse.json({ notebook });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const id = parseNotebookId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to delete this notebook." }, { status: 401 });
    }

    const userId = await getDatabaseUserId(user.id);
    if (userId === null) {
      return NextResponse.json({ error: "Your account profile is not ready." }, { status: 409 });
    }

    const [notebook] = await db
      .select({ id: notebooks.id, coverKey: notebooks.coverKey })
      .from(notebooks)
      .where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)))
      .limit(1);

    if (!notebook) {
      return NextResponse.json({ error: "Notebook not found." }, { status: 404 });
    }

    if (notebook.coverKey) {
      try {
        await deleteNotebookCover(notebook.coverKey);
      } catch {
        console.error("Notebook cover could not be removed before deleting the notebook.");
        return NextResponse.json(
          { error: "The notebook cover could not be removed. Please try again." },
          { status: 503 },
        );
      }
    }

    await db
      .delete(notebooks)
      .where(and(eq(notebooks.id, id), eq(notebooks.userId, userId)));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
