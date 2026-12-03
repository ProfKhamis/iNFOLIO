"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("token");
    const providerError = params.get("error");

    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );

    if (!token) {
      setError(providerError || "Google sign-in did not return a session. Please try again.");
      return;
    }

    let cancelled = false;

    async function exchangeToken() {
      try {
        const response = await fetch("/api/auth/exchange", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const payload: unknown = await response.json();

        if (!response.ok) {
          const message =
            typeof payload === "object" &&
            payload !== null &&
            "error" in payload &&
            typeof payload.error === "string"
              ? payload.error
              : "Google sign-in could not be completed. Please try again.";
          throw new Error(message);
        }

        if (!cancelled) {
          router.replace("/notebooks");
          router.refresh();
        }
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Google sign-in could not be completed. Please try again.",
          );
        }
      }
    }

    void exchangeToken();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="auth-status-page">
      <div className="auth-status-card">
        <BrandMark />
        {error ? (
          <>
            <h1>We couldn&apos;t sign you in</h1>
            <p role="alert">{error}</p>
            <Link className="auth-status-link" href="/sign-in">Back to sign in</Link>
          </>
        ) : (
          <>
            <h1>Finishing sign-in</h1>
            <p>Your secure Infolio session is being set up.</p>
            <span className="auth-spinner" aria-label="Loading" role="status" />
          </>
        )}
      </div>
    </main>
  );
}
