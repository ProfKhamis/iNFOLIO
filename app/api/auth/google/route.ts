import { NextResponse } from "next/server";

export async function GET() {
  const authUrl = process.env.AUTH_URL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!authUrl || !appUrl) {
    return NextResponse.json(
      { error: "AUTH_URL and NEXT_PUBLIC_APP_URL must be configured." },
      { status: 500 },
    );
  }

  let base: URL;
  try {
    base = new URL(authUrl);
  } catch {
    return NextResponse.json({ error: "AUTH_URL must be a valid absolute URL." }, { status: 500 });
  }

  if (
    (base.protocol !== "https:" && process.env.NODE_ENV === "production") ||
    (base.protocol !== "https:" && base.protocol !== "http:")
  ) {
    return NextResponse.json({ error: "AUTH_URL must use HTTPS in production." }, { status: 500 });
  }

  let appOrigin: URL;
  try {
    appOrigin = new URL(appUrl);
  } catch {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_APP_URL must be a valid absolute URL." },
      { status: 500 },
    );
  }

  if (
    (appOrigin.protocol !== "https:" && process.env.NODE_ENV === "production") ||
    (appOrigin.protocol !== "https:" && appOrigin.protocol !== "http:") ||
    appOrigin.username ||
    appOrigin.password
  ) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_APP_URL must be a valid HTTPS URL in production." },
      { status: 500 },
    );
  }

  const target = new URL(
    `${base.pathname.replace(/\/+$/, "")}/social/google`,
    base.origin,
  );
  const callbackUrl = new URL("/auth/callback", appOrigin.origin);
  target.searchParams.set("to", callbackUrl.toString());
  return NextResponse.redirect(target);
}
