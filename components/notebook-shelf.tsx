"use client";

import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  CreditCard,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { useSignOut } from "@/components/sign-out-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NotebookShelfProps = {
  name: string | null;
  email: string;
};

export function NotebookShelf({ name, email }: NotebookShelfProps) {
  const { signOut, isSubmitting, error } = useSignOut();
  const displayName = name?.trim() || email;
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="shelf-page">
      <header className="shelf-header">
        <Link className="shelf-brand" href="/notebooks" aria-label="Infolio home">
          <BrandMark />
          <span>infolio</span>
        </Link>

        <div className="shelf-header-actions">
          <label className="shelf-search">
            <Search aria-hidden="true" size={17} />
            <input
              aria-label="Search notebooks"
              placeholder="Search notebooks"
              disabled
              type="search"
            />
          </label>

          <button
            className="shelf-create-button"
            disabled
            title="Notebook creation is coming soon"
            type="button"
          >
            <Plus aria-hidden="true" size={17} />
            <span>Create Notebook</span>
          </button>

          <div className="shelf-profile">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Open account menu"
                className="shelf-profile-trigger"
              >
                <span className="shelf-avatar" aria-hidden="true">{initials}</span>
                <ChevronDown aria-hidden="true" size={15} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="shelf-account-menu">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <span className="shelf-menu-name">{displayName}</span>
                    <span className="shelf-menu-email">{email}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <Settings aria-hidden="true" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <CreditCard aria-hidden="true" />
                  Pricing &amp; Billing
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Sparkles aria-hidden="true" />
                  What&apos;s New
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={isSubmitting}
                  onClick={() => void signOut()}
                  className="shelf-sign-out-item"
                >
                  <LogOut aria-hidden="true" />
                  {isSubmitting ? "Signing out..." : "Sign Out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {error && <span className="shelf-sign-out-error" role="alert">{error}</span>}
          </div>
        </div>
      </header>

      <main className="shelf-main">
        <section className="shelf-welcome" aria-labelledby="shelf-heading">
          <div>
            <div className="shelf-eyebrow"><span /> YOUR PERSONAL LIBRARY</div>
            <h1 id="shelf-heading">Welcome back, <span>{name?.trim() || "friend"}</span></h1>
            <p>A home for everything you&apos;re curious about.</p>
          </div>
          <div className="shelf-welcome-mark" aria-hidden="true">
            <BookOpen size={24} strokeWidth={1.5} />
          </div>
        </section>

        <section className="shelf-library" aria-labelledby="notebooks-heading">
          <div className="shelf-section-heading">
            <div>
              <h2 id="notebooks-heading">Your notebooks</h2>
              <p>Your collection will grow as you create notebooks.</p>
            </div>
            <span className="shelf-count">0 notebooks</span>
          </div>

          <div className="shelf-empty-state">
            <div className="shelf-empty-art" aria-hidden="true">
              <span className="shelf-empty-art-book"><BookOpen size={27} strokeWidth={1.5} /></span>
              <span className="shelf-empty-art-plus"><Plus size={14} strokeWidth={2.5} /></span>
            </div>
            <span className="shelf-empty-eyebrow">YOUR SHELF IS READY</span>
            <h3>Create your first notebook</h3>
            <p>Start a space for your notes, research, and ideas you want to keep.</p>
            <button
              className="shelf-empty-create"
              disabled
              title="Notebook creation is coming soon"
              type="button"
            >
              <Plus aria-hidden="true" size={17} />
              Create a notebook
            </button>
          </div>
        </section>
      </main>
      <div className="shelf-footer">Made for the ideas you want to keep.</div>
    </div>
  );
}
