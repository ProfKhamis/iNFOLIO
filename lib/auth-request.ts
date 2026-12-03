import { NextResponse } from "next/server";
import { CloudHikeError, UserProfileError } from "@/lib/auth";

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function authErrorResponse(error: unknown): NextResponse {
  if (error instanceof CloudHikeError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof UserProfileError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }

  throw error;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

export function parseEmailPasswordBody(
  value: unknown,
  includeName: boolean,
): { name: string | null; email: string; password: string } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;

  const body = value as Record<string, unknown>;
  if (typeof body.email !== "string" || typeof body.password !== "string") return null;

  const email = body.email.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    body.password.length < 8 ||
    body.password.length > 128
  ) {
    return null;
  }

  let name: string | null = null;
  if (includeName) {
    if (typeof body.name !== "string") return null;
    name = body.name.trim();
    if (name.length < 1 || name.length > 100) return null;
  }

  return { name, email, password: body.password };
}

export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
