import { NextResponse } from "next/server";
import { signUpWithEmail, SESSION_COOKIE_NAME } from "@/lib/auth";
import {
  authErrorResponse,
  isSameOriginRequest,
  parseEmailPasswordBody,
  readJsonBody,
  sessionCookieOptions,
} from "@/lib/auth-request";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const input = parseEmailPasswordBody(await readJsonBody(request), true);
  if (!input || !input.name) {
    return NextResponse.json(
      { error: "Enter a name, a valid email address, and a password of at least 8 characters." },
      { status: 400 },
    );
  }

  try {
    const result = await signUpWithEmail(input.name, input.email, input.password);
    const response = NextResponse.json({ user: result.user });
    response.cookies.set(SESSION_COOKIE_NAME, result.token, sessionCookieOptions());
    return response;
  } catch (error) {
    return authErrorResponse(error);
  }
}
