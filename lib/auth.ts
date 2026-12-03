import "server-only";

import { cookies } from "next/headers";
import { db, users } from "@/db";

export const SESSION_COOKIE_NAME = "infolio_session";
export const MAX_SESSION_TOKEN_LENGTH = 3800;

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
};

type CloudHikeConfig = {
  authUrl: string;
  publishableKey: string;
};

type CloudHikeAuthResult = {
  token: string;
  user: AuthUser;
};

export class CloudHikeError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CloudHikeError";
  }
}

export class UserProfileError extends Error {
  constructor() {
    super("We couldn't save your account profile. Please try again.");
    this.name = "UserProfileError";
  }
}

function getCloudHikeConfig(): CloudHikeConfig {
  const authUrl = process.env.AUTH_URL;
  const publishableKey = process.env.AUTH_PUBLISHABLE_KEY;

  if (!authUrl || !publishableKey) {
    throw new CloudHikeError(
      "AUTH_URL and AUTH_PUBLISHABLE_KEY must be configured on the server.",
      500,
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(authUrl);
  } catch {
    throw new CloudHikeError("AUTH_URL must be a valid absolute URL.", 500);
  }

  if (
    (parsedUrl.protocol !== "https:" && process.env.NODE_ENV === "production") ||
    (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:")
  ) {
    throw new CloudHikeError("AUTH_URL must use HTTPS in production.", 500);
  }

  return { authUrl: authUrl.replace(/\/+$/, ""), publishableKey };
}

function endpoint(path: string): string {
  const { authUrl } = getCloudHikeConfig();
  return `${authUrl}/${path}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new CloudHikeError("CloudHike returned an unreadable response.", 502);
  }
}

async function responseError(response: Response): Promise<CloudHikeError> {
  const payload = await parseJson(response);
  const message =
    isRecord(payload) && typeof payload.message === "string"
      ? payload.message
      : "The authentication request could not be completed.";

  return new CloudHikeError(message, response.status >= 400 ? response.status : 502);
}

async function requestCloudHike(path: string, init: RequestInit): Promise<Response> {
  const { publishableKey } = getCloudHikeConfig();

  try {
    return await fetch(endpoint(path), {
      ...init,
      cache: "no-store",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "x-api-key": publishableKey,
        ...init.headers,
      },
    });
  } catch {
    throw new CloudHikeError("Could not reach the CloudHike authentication service.", 503);
  }
}

function readAuthUser(payload: unknown, fallbackName: string | null = null): AuthUser | null {
  if (!isRecord(payload)) return null;

  const nestedSession = isRecord(payload.session) ? payload.session : null;
  const candidate =
    (isRecord(payload.user) && payload.user) ||
    (nestedSession && isRecord(nestedSession.user) && nestedSession.user) ||
    payload;

  if (
    typeof candidate.id !== "string" ||
    !candidate.id ||
    typeof candidate.email !== "string" ||
    !candidate.email
  ) {
    return null;
  }

  return {
    id: candidate.id,
    email: candidate.email.trim().toLowerCase(),
    name: typeof candidate.name === "string" && candidate.name.trim()
      ? candidate.name.trim()
      : fallbackName,
  };
}

async function saveUserProfile(user: AuthUser): Promise<void> {
  try {
    await db
      .insert(users)
      .values({
        authId: user.id,
        name: user.name,
        email: user.email,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          authId: user.id,
          name: user.name,
        },
      });
  } catch {
    console.error("Could not save the authenticated user's profile to the database.");
    throw new UserProfileError();
  }
}

async function completeAuthResponse(
  response: Response,
  fallbackName: string | null = null,
): Promise<CloudHikeAuthResult> {
  if (!response.ok) throw await responseError(response);

  const payload = await parseJson(response);
  if (
    !isRecord(payload) ||
    typeof payload.token !== "string" ||
    !payload.token ||
    payload.token.length > MAX_SESSION_TOKEN_LENGTH
  ) {
    throw new CloudHikeError("CloudHike returned an invalid sign-in response.", 502);
  }

  const user = readAuthUser(payload, fallbackName);
  if (!user) {
    throw new CloudHikeError("CloudHike did not return a valid user profile.", 502);
  }

  await saveUserProfile(user);
  return { token: payload.token, user };
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<CloudHikeAuthResult> {
  const response = await requestCloudHike("sign-up/email", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });

  return completeAuthResponse(response, name);
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<CloudHikeAuthResult> {
  const response = await requestCloudHike("sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  return completeAuthResponse(response);
}

export async function getUserForToken(token: string): Promise<AuthUser | null> {
  const response = await requestCloudHike("get-session", {
    headers: { authorization: `Bearer ${token}` },
  });

  if (response.status === 401) return null;
  if (!response.ok) throw await responseError(response);

  const payload = await parseJson(response);
  if (payload === null) return null;

  const user = readAuthUser(payload);
  if (!user) {
    throw new CloudHikeError("CloudHike returned an invalid session response.", 502);
  }

  return user;
}

export async function exchangeOAuthToken(token: string): Promise<AuthUser> {
  if (token.length > MAX_SESSION_TOKEN_LENGTH) {
    throw new CloudHikeError("The Google sign-in token is too large to store securely.", 400);
  }

  const user = await getUserForToken(token);
  if (!user) {
    throw new CloudHikeError("The Google sign-in session is invalid or has expired.", 401);
  }

  await saveUserProfile(user);
  return user;
}

export async function revokeSession(token: string): Promise<void> {
  const response = await requestCloudHike("sign-out", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });

  if (response.status === 401) return;
  if (!response.ok) throw await responseError(response);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const user = await getUserForToken(token);
  if (!user) return null;

  return user;
}
