import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { SignOutButton } from "@/components/sign-out-button";
import { getCurrentUser } from "@/lib/auth";

export default async function NotebooksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return (
    <main className="workspace-page">
      <header className="workspace-header">
        <Link className="auth-brand workspace-brand" href="/">
          <BrandMark />
          <span>infolio</span>
        </Link>
        <div className="workspace-account">
          <span>{user.name || user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <section className="workspace-content">
        <span className="auth-eyebrow">YOUR WORKSPACE</span>
        <h1>Welcome{user.name ? `, ${user.name}` : ""}.</h1>
        <p>Your Infolio account is ready. Your notebooks and notes will live here.</p>
        <div className="workspace-empty">
          <span className="workspace-empty-icon" aria-hidden="true">✳</span>
          <h2>A fresh page</h2>
          <p>Start collecting the ideas you want to come back to.</p>
        </div>
      </section>
    </main>
  );
}
