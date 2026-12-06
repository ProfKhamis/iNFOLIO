import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { db, notebooks } from "@/db";
import { CloudHikeError, getCurrentUser, UserProfileError } from "@/lib/auth";
import {
  authErrorResponse,
  isSameOriginRequest,
  readRequestBody,
} from "@/lib/auth-request";
import {
  getNotebookAsset,
  NotebookStorageConfigurationError,
  uploadNotebookAsset,
} from "@/lib/notebook-storage";
import { getDatabaseUserId } from "@/lib/notebooks";

type RouteContext = { params: Promise<{ id: string }> };
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 32 * 1024;
const IMAGE_FORMATS: Record<string, string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

function parseNotebookId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

async function isValidImage(bytes: Uint8Array, contentType: string): Promise<boolean> {
  const format = IMAGE_FORMATS[contentType];
  if (!format) return false;
  try {
    const metadata = await sharp(bytes, {
      failOn: "warning",
      limitInputPixels: 50_000_000,
      sequentialRead: true,
    }).metadata();
    return metadata.format === format && !!metadata.width && !!metadata.height;
  } catch {
    return false;
  }
}

async function getOwnedNotebook(request: Request, rawId: string) {
  if (!isSameOriginRequest(request)) {
    return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) };
  }
  const notebookId = parseNotebookId(rawId);
  if (notebookId === null) {
    return { response: NextResponse.json({ error: "Notebook not found." }, { status: 404 }) };
  }
  const user = await getCurrentUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Please sign in to access this notebook." }, { status: 401 }) };
  }
  const userId = await getDatabaseUserId(user.id);
  if (userId === null) {
    return { response: NextResponse.json({ error: "Your account profile is not ready." }, { status: 409 }) };
  }
  const [notebook] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)))
    .limit(1);
  if (!notebook) {
    return { response: NextResponse.json({ error: "Notebook not found." }, { status: 404 }) };
  }
  return { notebookId, userId };
}

export async function POST(request: Request, context: RouteContext) {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Files must be 20 MB or smaller." }, { status: 413 });
  }
  try {
    const owner = await getOwnedNotebook(request, (await context.params).id);
    if ("response" in owner) return owner.response;

    let form: FormData;
    try {
      const body = await readRequestBody(request, MAX_REQUEST_BYTES);
      if (!body) {
        return NextResponse.json({ error: "Files must be 20 MB or smaller." }, { status: 413 });
      }
      form = await new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body,
      }).formData();
    } catch {
      return NextResponse.json({ error: "The uploaded file could not be read." }, { status: 400 });
    }

    const candidate = form.get("file");
    if (!(candidate instanceof File) || candidate.size === 0) {
      return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
    }
    if (candidate.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Files must be 20 MB or smaller." }, { status: 413 });
    }

    const filename = candidate.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180) || "download";
    const declaredType = candidate.type.toLowerCase();
    const isImage = declaredType.startsWith("image/");
    const content = new Uint8Array(await candidate.arrayBuffer());
    if (isImage && !(await isValidImage(content, declaredType))) {
      return NextResponse.json(
        { error: "Upload a valid JPEG, PNG, or WebP image." },
        { status: 400 },
      );
    }
    const contentType = isImage ? declaredType : "application/octet-stream";
    const key = `workspace-assets/${owner.userId}/${owner.notebookId}/${randomUUID()}`;
    await uploadNotebookAsset(
      key,
      content,
      contentType,
      isImage ? "inline" : "attachment",
      filename,
    );

    return NextResponse.json({
      asset: {
        key,
        name: filename,
        type: candidate.type || "application/octet-stream",
        url: `/api/notebooks/${owner.notebookId}/assets?key=${encodeURIComponent(key)}`,
      },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof NotebookStorageConfigurationError) {
      console.error("Notebook asset storage is unavailable.");
      return NextResponse.json({ error: "File storage is unavailable." }, { status: 503 });
    }
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("Notebook asset upload failed.");
    return NextResponse.json({ error: "The file could not be uploaded. Please try again." }, { status: 503 });
  }
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const owner = await getOwnedNotebook(request, (await context.params).id);
    if ("response" in owner) return owner.response;
    const key = new URL(request.url).searchParams.get("key");
    const prefix = `workspace-assets/${owner.userId}/${owner.notebookId}/`;
    if (!key || key.length > 240 || !key.startsWith(prefix) || !/^workspace-assets\/\d+\/\d+\/[\w-]+$/.test(key)) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    const asset = await getNotebookAsset(key);
    if (!asset.Body) {
      return NextResponse.json({ error: "File is unavailable." }, { status: 502 });
    }
    return new Response(asset.Body.transformToWebStream(), {
      headers: {
        "content-type": asset.ContentType || "application/octet-stream",
        "content-disposition": asset.ContentDisposition || "attachment",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof NotebookStorageConfigurationError) {
      console.error("Notebook asset storage is unavailable.");
      return NextResponse.json({ error: "File storage is unavailable." }, { status: 503 });
    }
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("Notebook asset could not be retrieved.");
    return NextResponse.json({ error: "File is unavailable." }, { status: 502 });
  }
}
