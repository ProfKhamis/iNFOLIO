"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function useSignOut() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function signOut() {
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/session", { method: "DELETE" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Could not sign out. Please try again.";
        setError(message);
        return;
      }

      router.replace("/sign-in");
      router.refresh();
    } catch {
      setError("We couldn't reach the authentication service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return { signOut, error, isSubmitting };
}

export function SignOutButton() {
  const { signOut, error, isSubmitting } = useSignOut();

  return (
    <div className="sign-out-wrap">
      <button className="sign-out-button" disabled={isSubmitting} onClick={() => void signOut()} type="button">
        {isSubmitting ? "Signing out..." : "Sign out"}
      </button>
      {error && <span className="sign-out-error" role="alert">{error}</span>}
    </div>
  );
}
