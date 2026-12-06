import { and, asc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, notebookPages, notebooks, pageElements, type PageElement } from "@/db";
import { CloudHikeError, getCurrentUser, UserProfileError } from "@/lib/auth";
import { authErrorResponse, isSameOriginRequest, readJsonBody } from "@/lib/auth-request";
import { getDatabaseUserId } from "@/lib/notebooks";

type RouteContext = { params: Promise<{ id: string }> };
type ElementInput = {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  data: Record<string, unknown>;
};
type PageInput = { id: string; template: string; elements: ElementInput[] };

const ELEMENT_KINDS = new Set([
  "text", "sticky", "shape", "image", "file", "link", "table", "code",
  "equation", "list", "ordered-list", "checklist", "stroke",
]);

function parseNotebookId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,80}$/.test(value);
}

function hasStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 100 &&
    value.every((item) => typeof item === "string" && item.length <= 2000);
}

function isValidElementData(
  kind: string,
  data: Record<string, unknown>,
  userId: number,
  notebookId: number,
): boolean {
  if (kind === "text" || kind === "sticky" || kind === "code" || kind === "equation") {
    if (typeof data.content !== "string" || data.content.length > 200_000) return false;
  }
  if (kind === "sticky" && !["#fff2a8", "#ffd9df", "#d9f3e5", "#dce9ff", "#eadfff"].includes(String(data.color))) {
    return false;
  }
  if (kind === "shape") {
    if (!["rectangle", "ellipse", "line", "arrow"].includes(String(data.variant))) return false;
    if (data.reverseX !== undefined && typeof data.reverseX !== "boolean") return false;
    if (data.reverseY !== undefined && typeof data.reverseY !== "boolean") return false;
  }
  if (kind === "stroke") {
    if (
      !["pen", "pencil", "highlighter"].includes(String(data.tool)) ||
      typeof data.color !== "string" ||
      !/^#[\da-f]{6}$/i.test(data.color) ||
      typeof data.size !== "number" ||
      !Number.isFinite(data.size) ||
      data.size < 1 ||
      data.size > 48 ||
      typeof data.opacity !== "number" ||
      !Number.isFinite(data.opacity) ||
      data.opacity < 0.1 ||
      data.opacity > 1 ||
      !Array.isArray(data.points) ||
      data.points.length < 1 ||
      data.points.length > 2000 ||
      data.points.some((point) =>
        !isRecord(point) ||
        typeof point.x !== "number" ||
        !Number.isFinite(point.x) ||
        point.x < 0 ||
        point.x > 100 ||
        typeof point.y !== "number" ||
        !Number.isFinite(point.y) ||
        point.y < 0 ||
        point.y > 100 ||
        typeof point.pressure !== "number" ||
        !Number.isFinite(point.pressure) ||
        point.pressure < 0 ||
        point.pressure > 1)
    ) return false;
  }
  if (kind === "link") {
    if (typeof data.url !== "string" || data.url.length > 2048) return false;
    try {
      if (!["http:", "https:"].includes(new URL(data.url).protocol)) return false;
    } catch {
      return false;
    }
    if (data.title !== undefined && (typeof data.title !== "string" || data.title.length > 300)) return false;
    if (
      data.description !== undefined &&
      (typeof data.description !== "string" || data.description.length > 1000)
    ) return false;
    if (
      data.siteName !== undefined &&
      (typeof data.siteName !== "string" || data.siteName.length > 200)
    ) return false;
    if (data.image !== undefined) {
      if (typeof data.image !== "string" || data.image.length > 2048) return false;
      try {
        const image = new URL(data.image);
        if (
          !["http:", "https:"].includes(image.protocol) ||
          image.username.length > 0 ||
          image.password.length > 0
        ) return false;
      } catch {
        return false;
      }
    }
  }
  if (kind === "image" || kind === "file") {
    if (
      typeof data.key !== "string" ||
      !data.key.startsWith(`workspace-assets/${userId}/${notebookId}/`) ||
      typeof data.url !== "string" ||
      data.url !== `/api/notebooks/${notebookId}/assets?key=${encodeURIComponent(data.key)}` ||
      typeof data.name !== "string" ||
      data.name.length > 180
    ) return false;
  }
  if (kind === "table") {
    if (
      !Array.isArray(data.rows) ||
      data.rows.length < 1 ||
      data.rows.length > 20 ||
      data.rows.some((row) => !Array.isArray(row) || row.length > 20 ||
        row.some((cell) => typeof cell !== "string" || cell.length > 2000))
    ) return false;
  }
  if (kind === "list" || kind === "ordered-list" || kind === "checklist") {
    if (!hasStringArray(data.items) || data.items.length < 1) return false;
    if (kind === "checklist" &&
      data.checked !== undefined &&
      (!Array.isArray(data.checked) || data.checked.some((checked) => typeof checked !== "boolean"))
    ) return false;
  }
  return true;
}

function parseDocument(value: unknown, userId: number, notebookId: number): PageInput[] | null {
  if (!isRecord(value) || !Array.isArray(value.pages) || value.pages.length < 1 || value.pages.length > 100) {
    return null;
  }

  const ids = new Set<string>();
  const elementIds = new Set<string>();
  let totalElements = 0;
  let totalStrokePoints = 0;
  const pages: PageInput[] = [];

  for (const candidate of value.pages) {
    if (
      !isRecord(candidate) ||
      !isIdentifier(candidate.id) ||
      ids.has(candidate.id) ||
      typeof candidate.template !== "string" ||
      candidate.template.length > 80 ||
      !Array.isArray(candidate.elements)
    ) return null;
    ids.add(candidate.id);
    totalElements += candidate.elements.length;
    if (totalElements > 2000) return null;

    const elements: ElementInput[] = [];
    for (const rawElement of candidate.elements) {
      if (
        !isRecord(rawElement) ||
        !isIdentifier(rawElement.id) ||
        elementIds.has(rawElement.id) ||
        typeof rawElement.kind !== "string" ||
        !ELEMENT_KINDS.has(rawElement.kind) ||
        typeof rawElement.x !== "number" ||
        typeof rawElement.y !== "number" ||
        typeof rawElement.width !== "number" ||
        typeof rawElement.height !== "number" ||
        ![rawElement.x, rawElement.y, rawElement.width, rawElement.height].every(Number.isInteger) ||
        rawElement.x < 0 ||
        rawElement.y < 0 ||
        rawElement.width < 1 ||
        rawElement.height < 1 ||
        rawElement.x + rawElement.width > 100 ||
        rawElement.y + rawElement.height > 100 ||
        !isRecord(rawElement.data) ||
        !isValidElementData(rawElement.kind, rawElement.data, userId, notebookId)
      ) return null;
      const elementData = rawElement.data;
      if (rawElement.kind === "stroke" && isRecord(elementData) && Array.isArray(elementData.points)) {
        totalStrokePoints += elementData.points.length;
        if (totalStrokePoints > 50_000) return null;
      }
      elementIds.add(rawElement.id);
      elements.push({
        id: rawElement.id,
        kind: rawElement.kind,
        x: rawElement.x,
        y: rawElement.y,
        width: rawElement.width,
        height: rawElement.height,
        data: rawElement.data,
      });
    }
    pages.push({ id: candidate.id, template: candidate.template, elements });
  }
  return pages;
}

async function getOwner(request: Request, rawId: string) {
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

export async function GET(request: Request, context: RouteContext) {
  try {
    const owner = await getOwner(request, (await context.params).id);
    if ("response" in owner) return owner.response;

    const pages = await db
      .select()
      .from(notebookPages)
      .where(eq(notebookPages.notebookId, owner.notebookId))
      .orderBy(asc(notebookPages.position));
    const elementsByPage = new Map<string, PageElement[]>();
    for (const page of pages) elementsByPage.set(page.id, []);
    if (pages.length) {
      const allElements = await db
        .select()
        .from(pageElements)
        .where(inArray(pageElements.pageId, pages.map((page) => page.id)))
        .orderBy(asc(pageElements.position));
      for (const element of allElements) {
        elementsByPage.get(element.pageId)?.push(element);
      }
    }

    return NextResponse.json({
      pages: pages.map((page) => ({
        id: page.id,
        template: page.template,
        elements: (elementsByPage.get(page.id) ?? []).map((element) => ({
          id: element.id,
          kind: element.kind,
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          data: element.data,
        })),
      })),
    });
  } catch (error) {
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("Notebook pages could not be loaded.");
    return NextResponse.json(
      { error: "Workspace storage is unavailable. Apply the latest database migration and try again." },
      { status: 503 },
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const owner = await getOwner(request, (await context.params).id);
    if ("response" in owner) return owner.response;

    const body = await readJsonBody(request, 4 * 1024 * 1024);
    const pages = parseDocument(body, owner.userId, owner.notebookId);
    if (!pages) {
      return NextResponse.json({ error: "The workspace content is invalid." }, { status: 400 });
    }

    await db.transaction(async (transaction) => {
      await transaction.delete(notebookPages).where(eq(notebookPages.notebookId, owner.notebookId));
      for (const [position, page] of pages.entries()) {
        await transaction.insert(notebookPages).values({
          id: page.id,
          notebookId: owner.notebookId,
          position,
          template: page.template,
        });
        if (page.elements.length) {
          await transaction.insert(pageElements).values(
            page.elements.map((element, elementPosition) => ({
              id: element.id,
              pageId: page.id,
              position: elementPosition,
              kind: element.kind,
              x: element.x,
              y: element.y,
              width: element.width,
              height: element.height,
              data: element.data,
            })),
          );
        }
      }
    });

    return NextResponse.json({ saved: true });
  } catch (error) {
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("Notebook page changes could not be saved.");
    return NextResponse.json(
      { error: "Workspace storage is unavailable. Apply the latest database migration and try again." },
      { status: 503 },
    );
  }
}
