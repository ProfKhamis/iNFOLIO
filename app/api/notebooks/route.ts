import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { db, notebooks } from "@/db";
import { getNotebookCoverUrl, isNotebookTemplate } from "@/lib/notebook-options";
import {
  authErrorResponse,
  isSameOriginRequest,
  readRequestBody,
} from "@/lib/auth-request";
import { getCurrentUser } from "@/lib/auth";
import { deleteNotebookCover, uploadNotebookCover } from "@/lib/notebook-storage";
import { getDatabaseUserId } from "@/lib/notebooks";

const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_COVER_BYTES + 32 * 1024;

const IMAGE_FORMATS: Record<string, string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

async function isAllowedImage(bytes: Uint8Array, contentType: string): Promise<boolean> {
  const expectedFormat = IMAGE_FORMATS[contentType];
  if (!expectedFormat) return false;

  const options = {
    failOn: "warning" as const,
    limitInputPixels: 50_000_000,
    sequentialRead: true,
  };

  try {
    const metadata = await sharp(bytes, options).metadata();
    if (
      metadata.format !== expectedFormat ||
      !metadata.width ||
      !metadata.height
    ) {
      return false;
    }

    await sharp(bytes, options).stats();
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "The cover image must be 5 MB or smaller." }, { status: 413 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to create a notebook." }, { status: 401 });
    }

    let form: FormData;
    try {
      const body = await readRequestBody(request, MAX_REQUEST_BYTES);
      if (!body) {
        return NextResponse.json(
          { error: "The cover image must be 5 MB or smaller." },
          { status: 413 },
        );
      }

      const boundedRequest = new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body,
      });
      form = await boundedRequest.formData();
    } catch {
      return NextResponse.json({ error: "The notebook details could not be read." }, { status: 400 });
    }

    const nameValue = form.get("name");
    const templateValue = form.get("template");
    const coverValue = form.get("coverId");
    const fileValue = form.get("cover");
    const name = typeof nameValue === "string" ? nameValue.trim() : "";
    const template = typeof templateValue === "string" ? templateValue : "";
    const coverId = typeof coverValue === "string" ? coverValue : "";
    const coverUrl = getNotebookCoverUrl(coverId);

    if (!name || name.length > 80) {
      return NextResponse.json(
        { error: "Enter a notebook name between 1 and 80 characters." },
        { status: 400 },
      );
    }
    if (!isNotebookTemplate(template) || !coverUrl) {
      return NextResponse.json({ error: "Choose a valid cover and page template." }, { status: 400 });
    }
    if (fileValue !== null && !(fileValue instanceof File)) {
      return NextResponse.json({ error: "The uploaded cover image is invalid." }, { status: 400 });
    }

    const customFile = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;
    if (customFile && customFile.size > MAX_COVER_BYTES) {
      return NextResponse.json({ error: "The cover image must be 5 MB or smaller." }, { status: 413 });
    }

    const databaseUserId = await getDatabaseUserId(user.id);

    if (databaseUserId === null) {
      return NextResponse.json(
        { error: "Your account profile is not ready. Please sign in again." },
        { status: 409 },
      );
    }

    let coverKey: string | null = null;
    if (customFile) {
      const contentType = customFile.type.toLowerCase();
      const extension =
        contentType === "image/jpeg"
          ? "jpg"
          : contentType === "image/png"
            ? "png"
            : contentType === "image/webp"
              ? "webp"
              : null;
      const content = new Uint8Array(await customFile.arrayBuffer());

      if (!extension || !(await isAllowedImage(content, contentType))) {
        return NextResponse.json(
          { error: "Upload a valid JPEG, PNG, or WebP cover image." },
          { status: 400 },
        );
      }

      coverKey = `covers/${databaseUserId}/${randomUUID()}.${extension}`;
      try {
        await uploadNotebookCover(coverKey, content, contentType);
      } catch {
        console.error("Notebook cover upload failed.");
        return NextResponse.json(
          { error: "The cover image could not be uploaded. Please try again." },
          { status: 503 },
        );
      }
    }

    try {
      const [notebook] = await db
        .insert(notebooks)
        .values({
          userId: databaseUserId,
          name,
          template,
          coverUrl: customFile ? null : coverUrl,
          coverKey,
        })
        .returning();

      return NextResponse.json({ notebook }, { status: 201 });
    } catch {
      if (coverKey) {
        try {
          const [savedNotebook] = await db
            .select()
            .from(notebooks)
            .where(and(eq(notebooks.userId, databaseUserId), eq(notebooks.coverKey, coverKey)))
            .limit(1);
          if (savedNotebook) {
            return NextResponse.json({ notebook: savedNotebook }, { status: 201 });
          }
        } catch {
          console.error("Notebook save outcome could not be verified; cover cleanup was deferred.");
          return NextResponse.json(
            { error: "The notebook could not be saved. Please try again." },
            { status: 503 },
          );
        }

        try {
          await deleteNotebookCover(coverKey);
        } catch {
          console.error("Orphaned notebook cover cleanup failed.");
        }
      }
      console.error("Notebook details could not be saved.");
      return NextResponse.json(
        { error: "The notebook could not be saved. Please try again." },
        { status: 503 },
      );
    }
  } catch (error) {
    return authErrorResponse(error);
  }
}
