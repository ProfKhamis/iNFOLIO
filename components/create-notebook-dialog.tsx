"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  BookOpen,
  Check,
  ImagePlus,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  NOTEBOOK_COVERS,
  NOTEBOOK_TEMPLATE_CATEGORIES,
} from "@/lib/notebook-options";

type SignatureTemplatePreview = {
  eyebrow: string;
  title: string;
  sections: readonly string[];
  footer: string;
};

const SIGNATURE_TEMPLATE_PREVIEWS: Record<string, SignatureTemplatePreview> = {
  "client-project-kit": {
    eyebrow: "CLIENT / WORKSPACE",
    title: "Client project",
    sections: ["Project brief", "Deliverables", "Next check-in"],
    footer: "3 deliverables / in progress",
  },
  "creator-calendar": {
    eyebrow: "PUBLISHING / MAY",
    title: "Content calendar",
    sections: ["Editorial", "Social", "Newsletter"],
    footer: "Ideas / 04",
  },
  "executive-brief": {
    eyebrow: "DECISION / 01",
    title: "Executive brief",
    sections: ["Context", "Options", "Recommendation"],
    footer: "Owner / due date",
  },
  "product-launch": {
    eyebrow: "GO-TO-MARKET",
    title: "Launch playbook",
    sections: ["Positioning", "Milestones", "Success metrics"],
    footer: "Launch date / 02 Sep",
  },
  "quarterly-roadmap": {
    eyebrow: "PRODUCT / Q3",
    title: "Quarterly roadmap",
    sections: ["Now", "Next", "Later"],
    footer: "3 initiatives / 2 owners",
  },
  "research-dossier": {
    eyebrow: "FIELD NOTES / 01",
    title: "Research dossier",
    sections: ["Question", "Sources", "Synthesis"],
    footer: "12 sources / 4 findings",
  },
};

type CreateNotebookDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function TemplatePreview({ templateId }: { templateId: string }) {
  const signaturePreview = SIGNATURE_TEMPLATE_PREVIEWS[templateId];

  return (
    <div className={`template-preview template-preview--${templateId}`} aria-hidden="true">
      <div className="template-art-page">
        {signaturePreview ? (
          <div className="template-art-signature">
            <div className="template-art-signature-header">
              <span>{signaturePreview.eyebrow}</span>
              <i />
            </div>
            <strong className="template-art-signature-title">
              {signaturePreview.title}
            </strong>
            <div
              className={`template-art-signature-grid template-art-signature-grid--${templateId}`}
            >
              {signaturePreview.sections.map((section) => (
                <div className="template-art-signature-card" key={section}>
                  <span>{section}</span>
                  <i />
                  <i />
                </div>
              ))}
            </div>
            <div className="template-art-signature-footer">
              <i />
              <span>{signaturePreview.footer}</span>
            </div>
          </div>
        ) : (
          <>
            <span className="template-art-heading" />
            <span className="template-art-subheading" />
            <div className="template-art-lines">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="template-art-accent" />
          </>
        )}
      </div>
    </div>
  );
}

export function CreateNotebookDialog({
  open,
  onOpenChange,
}: CreateNotebookDialogProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const templateScrollRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [coverId, setCoverId] = useState<string>(NOTEBOOK_COVERS[0].id);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [templateId, setTemplateId] = useState("blank");
  const [categoryName, setCategoryName] = useState<string>("All");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const selectedCover = NOTEBOOK_COVERS.find((cover) => cover.id === coverId)!;
  const visibleCategories =
    categoryName === "All"
      ? NOTEBOOK_TEMPLATE_CATEGORIES
      : NOTEBOOK_TEMPLATE_CATEGORIES.filter(
          (category) => category.name === categoryName,
        );
  let visibleTemplateCount = 0;
  for (const category of visibleCategories) {
    visibleTemplateCount += category.templates.length;
  }

  function selectBuiltInCover(id: string) {
    setCoverId(id);
    setCoverFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function selectTemplateCategory(name: string) {
    setCategoryName(name);
    templateScrollRef.current?.scrollTo({ top: 0 });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmitting) return;
    onOpenChange(nextOpen);
    if (nextOpen) setError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const form = new FormData();
    form.set("name", name);
    form.set("coverId", coverId);
    form.set("template", templateId);
    if (coverFile) form.set("cover", coverFile);

    try {
      const response = await fetch("/api/notebooks", {
        method: "POST",
        body: form,
      });
      const payload: { error?: string; notebook?: { id: number } } =
        await response.json();

      if (!response.ok) {
        setError(payload.error || "Your notebook could not be created. Please try again.");
        return;
      }

      if (!payload.notebook?.id) {
        setError("Your notebook was created, but its workspace could not be opened.");
        return;
      }

      onOpenChange(false);
      setName("");
      setCoverFile(null);
      setTemplateId("blank");
      setCategoryName("All");
      setCoverId(NOTEBOOK_COVERS[0].id);
      router.push(`/notebooks/${payload.notebook.id}`);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Your notebook could not be created. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="notebook-dialog"
        showCloseButton={false}
        aria-describedby="notebook-dialog-description"
      >
        <form className="notebook-dialog-form" onSubmit={handleSubmit}>
          <header className="notebook-dialog-header">
            <div className="notebook-dialog-heading">
              <span className="notebook-dialog-icon" aria-hidden="true">
                <BookOpen size={19} />
              </span>
              <div>
                <DialogTitle className="notebook-dialog-title">Create a notebook</DialogTitle>
                <DialogDescription
                  className="notebook-dialog-description"
                  id="notebook-dialog-description"
                >
                  Make a space for your notes, plans, and ideas.
                </DialogDescription>
              </div>
            </div>
            <DialogClose
              aria-label="Close create notebook dialog"
              className="notebook-dialog-close"
              disabled={isSubmitting}
              type="button"
            >
              <X size={18} />
            </DialogClose>
          </header>

          <div className="notebook-dialog-sections">
            <section className="notebook-cover-section" aria-labelledby="notebook-cover-title">
              <div className="notebook-cover-intro">
                <div
                  aria-label={`${name.trim() || "Untitled notebook"} cover preview`}
                  className="notebook-cover-preview"
                  role="img"
                  style={{
                    backgroundImage: `url("${coverPreviewUrl ?? selectedCover.url}")`,
                  }}
                >
                  <span>{name.trim() || "Untitled notebook"}</span>
                </div>
                <div className="notebook-name-field">
                  <label htmlFor="notebook-name">Notebook name</label>
                  <input
                    id="notebook-name"
                    autoFocus
                    maxLength={80}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g. Studio notes"
                    required
                    value={name}
                  />
                  <span>{name.length}/80</span>
                </div>
              </div>
              <div className="notebook-section-heading notebook-cover-heading">
                <div>
                  <h3 id="notebook-cover-title">Cover</h3>
                  <p>Choose a design or upload your own.</p>
                </div>
                <button
                  className="notebook-cover-upload-button"
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                >
                  <ImagePlus aria-hidden="true" size={14} />
                  Upload
                </button>
              </div>
              <div className="notebook-cover-scroll">
                <div className="notebook-cover-grid">
                  {NOTEBOOK_COVERS.map((cover) => (
                    <button
                      aria-label={`${cover.label} cover`}
                      aria-pressed={!coverFile && cover.id === coverId}
                      className={`notebook-cover-option${!coverFile && cover.id === coverId ? " is-selected" : ""}`}
                      key={cover.id}
                      onClick={() => selectBuiltInCover(cover.id)}
                      style={{ backgroundImage: `url("${cover.url}")` }}
                      type="button"
                    >
                      <span className="notebook-cover-label">{cover.label}</span>
                      {!coverFile && cover.id === coverId && (
                        <span className="notebook-cover-check" aria-hidden="true">
                          <Check size={14} />
                        </span>
                      )}
                    </button>
                  ))}
                  {coverFile && coverPreviewUrl && (
                    <button
                      aria-label={`Custom cover: ${coverFile.name}`}
                      aria-pressed="true"
                      className="notebook-cover-option is-selected"
                      onClick={() => fileInputRef.current?.click()}
                      style={{ backgroundImage: `url("${coverPreviewUrl}")` }}
                      type="button"
                    >
                      <span className="notebook-cover-label">Your upload</span>
                      <span className="notebook-cover-check" aria-hidden="true">
                        <Check size={14} />
                      </span>
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Upload a custom notebook cover"
                    className="notebook-file-input"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setError(null);
                      setCoverFile(file);
                    }}
                    type="file"
                  />
                </div>
              </div>
            </section>

            <section
              className="notebook-template-section"
              aria-labelledby="notebook-template-title"
            >
              <div className="notebook-section-heading">
                <div>
                  <h3 id="notebook-template-title">Page template</h3>
                  <p>Choose the layout for new pages.</p>
                </div>
                <span className="notebook-template-count">
                  <Sparkles size={13} />
                  {visibleTemplateCount} layouts
                </span>
              </div>
              <div className="notebook-template-categories" aria-label="Template categories">
                {["All", ...NOTEBOOK_TEMPLATE_CATEGORIES.map((category) => category.name)].map(
                  (name) => (
                    <button
                      aria-pressed={name === categoryName}
                      className={`notebook-template-category${name === categoryName ? " is-active" : ""}`}
                      key={name}
                      onClick={() => selectTemplateCategory(name)}
                      type="button"
                    >
                      {name}
                    </button>
                  ),
                )}
              </div>
              <div className="notebook-template-scroll" ref={templateScrollRef}>
                {visibleCategories.map((category) => (
                  <section
                    aria-labelledby={`notebook-template-group-${category.name.toLowerCase()}`}
                    className="notebook-template-group"
                    key={category.name}
                  >
                    <h4
                      className="notebook-template-group-title"
                      id={`notebook-template-group-${category.name.toLowerCase()}`}
                    >
                      {category.name}
                    </h4>
                    <div className="notebook-template-grid">
                      {category.templates.map((template) => (
                        <button
                          aria-pressed={template.id === templateId}
                          className={`notebook-template-option${template.id === templateId ? " is-selected" : ""}`}
                          key={template.id}
                          onClick={() => setTemplateId(template.id)}
                          type="button"
                        >
                          <TemplatePreview templateId={template.id} />
                          <span className="notebook-template-copy">
                            <strong>{template.name}</strong>
                            <small>{template.description}</small>
                          </span>
                          {template.id === templateId && (
                            <span className="notebook-template-check" aria-label="Selected">
                              <Check size={12} />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
              <p className="notebook-template-note">
                <Sparkles size={13} />
                All layouts are shown. Filter by category or scroll to explore.
              </p>
            </section>
          </div>

          <footer className="notebook-dialog-footer">
            <p className="notebook-dialog-error" role="alert">
              {error}
            </p>
            <div className="notebook-dialog-footer-actions">
              <DialogClose
                className="notebook-cancel-button"
                disabled={isSubmitting}
                type="button"
              >
                Cancel
              </DialogClose>
              <button
                className="notebook-submit-button"
                disabled={isSubmitting || !name.trim()}
                type="submit"
              >
                {isSubmitting ? (
                  <>
                    <span className="notebook-submit-spinner" aria-hidden="true" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus size={16} />
                    Create notebook
                    <ArrowUp className="notebook-submit-arrow" size={14} />
                  </>
                )}
              </button>
            </div>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
