import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, notebooks, users } from "@/db";
import { CloudHikeError, getCurrentUser, UserProfileError } from "@/lib/auth";
import { authErrorResponse } from "@/lib/auth-request";
import {
  getNotebookCover,
  NotebookStorageConfigurationError,
} from "@/lib/notebook-storage";

const ALLOWED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to view this cover." }, { status: 401 });
    }

    const key = new URL(request.url).searchParams.get("key");
    if (!key || key.length > 240) {
      return NextResponse.json({ error: "Cover not found." }, { status: 404 });
    }

    const [ownedCover] = await db
      .select({ key: notebooks.coverKey })
      .from(notebooks)
      .innerJoin(users, eq(notebooks.userId, users.id))
      .where(and(eq(users.authId, user.id), eq(notebooks.coverKey, key)))
      .limit(1);

    if (!ownedCover) {
      return NextResponse.json({ error: "Cover not found." }, { status: 404 });
    }

    const cover = await getNotebookCover(key);
    const contentType = cover.ContentType?.toLowerCase();
    if (!cover.Body || !contentType || !ALLOWED_CONTENT_TYPES.has(contentType)) {
      return NextResponse.json({ error: "Cover image is unavailable." }, { status: 502 });
    }

    return new Response(cover.Body.transformToWebStream(), {
      headers: {
        "content-type": contentType,
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof NotebookStorageConfigurationError) {
      console.error("Notebook cover storage is unavailable.");
      return NextResponse.json({ error: "Cover storage is unavailable." }, { status: 503 });
    }
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("Notebook cover could not be retrieved.");
    return NextResponse.json({ error: "Cover image is unavailable." }, { status: 502 });
  }
}
