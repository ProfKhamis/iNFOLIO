import { NextResponse } from "next/server";
import {
  exchangeOAuthToken,
  MAX_SESSION_TOKEN_LENGTH,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import {
  authErrorResponse,
  isSameOriginRequest,
  readJsonBody,
  sessionCookieOptions,
} from "@/lib/auth-request";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const body = await readJsonBody(request);
  const token =
    typeof body === "object" &&
    body !== null &&
    !Array.isArray(body) &&
    "token" in body &&
    typeof body.token === "string"
      ? body.token
      : null;

  if (!token || token.length > MAX_SESSION_TOKEN_LENGTH) {
    return NextResponse.json({ error: "The sign-in token is invalid." }, { status: 400 });
  }

  try {
    const user = await exchangeOAuthToken(token);
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    return authErrorResponse(error);
  }
}
