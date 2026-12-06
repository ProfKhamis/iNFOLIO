import { NextResponse } from "next/server";
import { CloudHikeError, getCurrentUser, UserProfileError } from "@/lib/auth";
import { authErrorResponse, isSameOriginRequest, readJsonBody } from "@/lib/auth-request";
import { getLinkPreview, LinkPreviewError } from "@/lib/link-preview";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to preview links." }, { status: 401 });
    }

    const body = await readJsonBody(request, 4096);
    if (!isRecord(body) || typeof body.url !== "string" || body.url.length > 2048) {
      return NextResponse.json({ error: "Provide a valid web link." }, { status: 400 });
    }

    const preview = await getLinkPreview(body.url);
    return NextResponse.json({ preview }, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof LinkPreviewError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    throw error;
  }
}
