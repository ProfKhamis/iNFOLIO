"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const isSignUp = mode === "sign-up";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Authentication failed. Please try again.";
        setError(message);
        return;
      }

      router.replace("/notebooks");
      router.refresh();
    } catch {
      setError("We couldn't reach the authentication service. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className={`auth-page${isSignUp ? " auth-page-sign-up" : ""}`}>
      <section className="auth-showcase" aria-label="About Infolio">
        <Link className="auth-brand" href="/">
          <BrandMark />
          <span>infolio</span>
        </Link>
        <div className="showcase-copy">
          <span className="showcase-kicker">A calmer way to think</span>
          <h1>Your ideas, connected.</h1>
          <p>
            Give your research a home. Capture notes, build knowledge, and let AI
            help you make sense of it all.
          </p>
        </div>
        <div className="notebook-preview" aria-hidden="true">
          <div className="preview-toolbar">
            <span className="preview-dot" />
            <span className="preview-dot" />
            <span className="preview-dot" />
            <span className="preview-toolbar-label">Research notebook</span>
          </div>
          <div className="preview-content">
            <div className="preview-sidebar">
              <span className="preview-sidebar-title">YOUR SPACE</span>
              <span className="preview-nav-item preview-nav-active"><i /> Product ideas</span>
              <span className="preview-nav-item"><i /> Reading list</span>
              <span className="preview-nav-item"><i /> Weekly review</span>
            </div>
            <div className="preview-note">
              <span className="preview-note-date">MONDAY, 9:41 AM</span>
              <span className="preview-note-title">The shape of a good idea</span>
              <span className="preview-line preview-line-long" />
              <span className="preview-line" />
              <span className="preview-line preview-line-short" />
              <div className="preview-ai-card">
                <span className="preview-ai-icon">✳</span>
                <span>3 connections found in your notes</span>
              </div>
            </div>
          </div>
        </div>
        <span className="showcase-footer">A little more clarity, every day.</span>
      </section>

      <section className={`auth-panel${isSignUp ? " auth-panel-sign-up" : ""}`}>
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <BrandMark />
            <span>infolio</span>
          </div>
          <span className="auth-eyebrow">{isSignUp ? "GET STARTED" : "WELCOME BACK"}</span>
          <h2>{isSignUp ? "Create your account" : "Sign in to Infolio"}</h2>
          <p className="auth-subtitle">
            {isSignUp
              ? "Start building a home for everything you learn."
              : "Pick up where your thinking left off."}
          </p>

          <a className="google-button" href="/api/auth/google">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="google-mark">
              <path fill="#4285F4" d="M21.35 12.22c0-.71-.06-1.39-.18-2.04H12v3.86h5.24a4.49 4.49 0 0 1-1.94 2.95v2.42h3.14c1.84-1.69 2.91-4.18 2.91-7.19Z" />
              <path fill="#34A853" d="M12 21.75c2.63 0 4.83-.87 6.44-2.34l-3.14-2.42c-.87.58-1.98.93-3.3.93-2.54 0-4.7-1.71-5.48-4.01H3.28v2.5A9.72 9.72 0 0 0 12 21.75Z" />
              <path fill="#FBBC05" d="M6.52 13.91a5.85 5.85 0 0 1 0-3.82v-2.5H3.28a9.75 9.75 0 0 0 0 8.82l3.24-2.5Z" />
              <path fill="#EA4335" d="M12 6.08c1.43 0 2.71.49 3.72 1.47l2.79-2.79C16.82 3.15 14.63 2.25 12 2.25a9.72 9.72 0 0 0-8.72 5.34l3.24 2.5C7.3 7.79 9.46 6.08 12 6.08Z" />
            </svg>
            Continue with Google
          </a>

          <div className="auth-divider"><span>or continue with email</span></div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignUp && (
              <label className="auth-field">
                <span>Name</span>
                <input
                  autoComplete="name"
                  maxLength={100}
                  name="name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                  required
                  value={name}
                />
              </label>
            )}
            <label className="auth-field">
              <span>Email address</span>
              <input
                autoComplete="email"
                maxLength={254}
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input
                autoComplete={isSignUp ? "new-password" : "current-password"}
                maxLength={128}
                minLength={8}
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                required
                type="password"
                value={password}
              />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting
                ? "Please wait..."
                : isSignUp
                  ? "Create account"
                  : "Sign in"}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-switch">
            {isSignUp ? "Already have an account?" : "New to Infolio?"}{" "}
            <Link href={isSignUp ? "/sign-in" : "/sign-up"}>
              {isSignUp ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <p className="auth-legal">
            By continuing, you agree to use Infolio responsibly and keep your account secure.
          </p>
        </div>
      </section>
    </main>
  );
}
