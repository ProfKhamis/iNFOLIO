"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NotebookActionsProps = {
  notebookId: number;
  notebookName: string;
  onMessage: (message: string | null) => void;
};

type ActionResponse = {
  error?: string;
  warning?: string;
};

export function NotebookActions({
  notebookId,
  notebookName,
  onMessage,
}: NotebookActionsProps) {
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(notebookName);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function openDialog(mode: "rename" | "delete") {
    setIsMenuOpen(false);
    setError(null);
    onMessage(null);
    if (mode === "rename") setName(notebookName);
    setDialog(mode);
  }

  function handleOpenChange(open: boolean) {
    if (!open && isSubmitting) return;
    setDialog(open ? dialog : null);
    if (open) setError(null);
  }

  async function submitRename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/notebooks/${notebookId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const payload: ActionResponse = await response.json();

      if (!response.ok) {
        setError(payload.error || "The notebook could not be renamed. Please try again.");
        return;
      }

      setDialog(null);
      onMessage("Notebook renamed.");
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The notebook could not be renamed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function deleteNotebook() {
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/notebooks/${notebookId}`, {
        method: "DELETE",
      });
      const payload: ActionResponse = await response.json();

      if (!response.ok) {
        setError(payload.error || "The notebook could not be deleted. Please try again.");
        return;
      }

      setDialog(null);
      onMessage(payload.warning ?? null);
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The notebook could not be deleted. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      {dialog === null && (
        <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
          <DropdownMenuTrigger
            aria-label={`More options for ${notebookName}`}
            className="shelf-notebook-menu-trigger"
          >
            <MoreHorizontal aria-hidden="true" size={19} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="shelf-notebook-menu">
            <DropdownMenuItem onClick={() => openDialog("rename")}>
              <Pencil aria-hidden="true" />
              Rename notebook
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => openDialog("delete")}
              variant="destructive"
            >
              <Trash2 aria-hidden="true" />
              Delete notebook
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {dialog !== null && (
        <Dialog open onOpenChange={handleOpenChange}>
          <DialogContent
            aria-describedby={`notebook-action-description-${notebookId}`}
            className="notebook-action-dialog"
            showCloseButton={false}
          >
            {dialog === "rename" ? (
              <form className="notebook-action-form" onSubmit={submitRename}>
                <DialogTitle className="notebook-action-title">Rename notebook</DialogTitle>
                <DialogDescription
                  className="notebook-action-description"
                  id={`notebook-action-description-${notebookId}`}
                >
                  Choose a new name for “{notebookName}”.
                </DialogDescription>
                <label
                  className="notebook-action-label"
                  htmlFor={`notebook-rename-${notebookId}`}
                >
                  Notebook name
                </label>
                <input
                  autoFocus
                  id={`notebook-rename-${notebookId}`}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
                {error && (
                  <p className="notebook-action-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="notebook-action-buttons">
                  <DialogClose
                    className="notebook-action-cancel"
                    disabled={isSubmitting}
                    type="button"
                  >
                    Cancel
                  </DialogClose>
                  <button
                    className="notebook-action-confirm"
                    disabled={isSubmitting || !name.trim()}
                    type="submit"
                  >
                    {isSubmitting ? "Saving..." : "Save name"}
                  </button>
                </div>
              </form>
            ) : dialog === "delete" ? (
              <div className="notebook-action-form">
                <DialogTitle className="notebook-action-title">Delete notebook?</DialogTitle>
                <DialogDescription
                  className="notebook-action-description"
                  id={`notebook-action-description-${notebookId}`}
                >
                  “{notebookName}” and its uploaded cover will be permanently deleted. This cannot
                  be undone.
                </DialogDescription>
                {error && (
                  <p className="notebook-action-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="notebook-action-buttons">
                  <DialogClose
                    className="notebook-action-cancel"
                    disabled={isSubmitting}
                    type="button"
                  >
                    Cancel
                  </DialogClose>
                  <button
                    className="notebook-action-delete"
                    disabled={isSubmitting}
                    onClick={() => void deleteNotebook()}
                    type="button"
                  >
                    {isSubmitting ? "Deleting..." : "Delete notebook"}
                  </button>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
