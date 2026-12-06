"use client";

import * as React from "react";
import Link from "next/link";
import {
  Add01Icon,
  AiMagicIcon,
  ArrowLeft01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Copy01Icon,
  CursorPointer01Icon,
  Delete02Icon,
  Eraser01Icon,
  FileAddIcon,
  ImageAdd01Icon,
  MoreHorizontalIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PenTool01Icon,
  PencilEdit01Icon,
  Redo02Icon,
  Share08Icon,
  Settings01Icon,
  StickyNote01Icon,
  TextIcon,
  Undo02Icon,
  ZoomInAreaIcon,
  ZoomOutAreaIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NOTEBOOK_TEMPLATES } from "@/lib/notebook-options";

type NotebookWorkspaceProps = {
  notebook: {
    id: number;
    name: string;
    template: string;
  };
};

type NotebookPage = {
  id: number;
  template: string;
};

const tools = [
  {
    id: "cursor",
    label: "Cursor",
    description: "Select and move items on the page — coming soon",
    icon: CursorPointer01Icon,
  },
  {
    id: "ai",
    label: "AI Cursor",
    description: "Select items with AI assistance — coming soon",
    icon: AiMagicIcon,
  },
  {
    id: "text",
    label: "Text",
    description: "Add text to the page — coming soon",
    icon: TextIcon,
  },
  {
    id: "sticky",
    label: "Sticky notes",
    description: "Add a sticky note — coming soon",
    icon: StickyNote01Icon,
  },
] as const;

function WorkspaceTooltip({
  label,
  children,
}: {
  label: string;
  children: React.ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function getTemplateName(templateId: string): string {
  return NOTEBOOK_TEMPLATES.find((template) => template.id === templateId)?.name ?? "Blank";
}

function PageSurface({
  pageNumber,
  template,
  thumbnail = false,
}: {
  pageNumber: number;
  template: string;
  thumbnail?: boolean;
}) {
  const isStructured = !["blank", "lined", "grid", "dotted"].includes(template);

  return (
    <div
      aria-label={`${getTemplateName(template)} page ${pageNumber}`}
      className={`workspace-paper workspace-paper--${template}${thumbnail ? " workspace-paper--thumbnail" : ""}`}
      role={thumbnail ? undefined : "group"}
    >
      {!thumbnail && (
        <span className="workspace-paper-number">
          {String(pageNumber).padStart(2, "0")}
        </span>
      )}
      {isStructured && !thumbnail && (
        <div className="workspace-template-scaffold" aria-hidden="true">
          <span className="workspace-template-kicker">
            {getTemplateName(template).toUpperCase()}
          </span>
          <span className="workspace-template-heading" />
          <span className="workspace-template-rule" />
          <span className="workspace-template-line" />
          <span className="workspace-template-line workspace-template-line--short" />
          <span className="workspace-template-line" />
          <span className="workspace-template-line workspace-template-line--medium" />
          <span className="workspace-template-rule workspace-template-rule--lower" />
        </div>
      )}
    </div>
  );
}

export function NotebookWorkspaceLegacy({ notebook }: NotebookWorkspaceProps) {
  const [pages, setPages] = React.useState<NotebookPage[]>([
    { id: 1, template: notebook.template },
  ]);
  const [activePageId, setActivePageId] = React.useState(1);
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [activeTool, setActiveTool] = React.useState<string>("cursor");
  const [zoom, setZoom] = React.useState(100);
  const [notice, setNotice] = React.useState<string | null>(null);
  const imageInputRef = React.useRef<HTMLInputElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const nextPageIdRef = React.useRef(2);
  const activePage = pages.find((page) => page.id === activePageId) ?? pages[0];

  function scrollToPage(pageId: number) {
    setActivePageId(pageId);
    document.getElementById(`workspace-page-${pageId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }
  function addPage(template = activePage?.template ?? "blank", afterPageId?: number) {
    const id = nextPageIdRef.current++;
    setPages((currentPages) => {
      if (afterPageId === undefined) return [...currentPages, { id, template }];
      const index = currentPages.findIndex((page) => page.id === afterPageId);
      return [
        ...currentPages.slice(0, index + 1),
        { id, template },
        ...currentPages.slice(index + 1),
      ];
    });
    setNotice(null);
    window.setTimeout(() => scrollToPage(id), 30);
  }

  function duplicatePage(page: NotebookPage) {
    const id = nextPageIdRef.current++;
    const pageIndex = pages.findIndex((item) => item.id === page.id);
    setPages((currentPages) => [
      ...currentPages.slice(0, pageIndex + 1),
      { ...page, id },
      ...currentPages.slice(pageIndex + 1),
    ]);
    setNotice(null);
    window.setTimeout(() => scrollToPage(id), 30);
  }

  function deletePage(pageId: number) {
    if (pages.length === 1) {
      setNotice("A notebook needs at least one page. Kindly add a new page before deleting this one.");
      return;
    }

    const nextPages = pages.filter((page) => page.id !== pageId);
    setPages(nextPages);
    if (pageId === activePageId) {
      const nextPage = nextPages[Math.max(0, pages.findIndex((page) => page.id === pageId) - 1)];
      window.setTimeout(() => scrollToPage(nextPage.id), 30);
    }
    setNotice(null);
  }

  function changePageTemplate(pageId: number, template: string) {
    setPages((currentPages) =>
      currentPages.map((page) => (page.id === pageId ? { ...page, template } : page)),
    );
    setNotice(null);
  }

  async function shareNotebook() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Workspace link copied to clipboard.");
    } catch {
      setNotice("The workspace link could not be copied. You can copy it from your browser.");
    }
  }

  function handleUpload(file: File | undefined) {
    if (file) setNotice(`${file.name} is ready to add. Editing tools are coming soon.`);
  }

  return (
    <TooltipProvider delay={350}>
    <main className="notebook-workspace">
      <header className="workspace-header">
        <div className="workspace-header-left">
          <WorkspaceTooltip label="Back to your notebooks">
            <Link className="workspace-back" href="/notebooks" aria-label="Back to notebooks">
              <HugeiconsIcon icon={ArrowLeft01Icon} size={19} strokeWidth={1.8} />
            </Link>
          </WorkspaceTooltip>
          <span className="workspace-header-divider" />
          <WorkspaceTooltip label={sidebarOpen ? "Hide page sidebar" : "Show page sidebar"}>
            <button
              aria-label={sidebarOpen ? "Hide page sidebar" : "Show page sidebar"}
              aria-pressed={sidebarOpen}
              className="workspace-icon-button workspace-sidebar-toggle"
              onClick={() => setSidebarOpen((open) => !open)}
              type="button"
            >
              <HugeiconsIcon
                icon={sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon}
                size={19}
                strokeWidth={1.8}
              />
            </button>
          </WorkspaceTooltip>
          <span className="workspace-header-divider workspace-title-divider" />
          <h1 className="workspace-notebook-name" title={notebook.name}>
            {notebook.name}
          </h1>
        </div>

        <nav className="workspace-tools" aria-label="Notebook tools">
          {tools.map((tool) => (
            <WorkspaceTooltip key={tool.id} label={tool.description}>
              <button
                aria-pressed={activeTool === tool.id}
                className={`workspace-tool${activeTool === tool.id ? " is-active" : ""}${tool.id === "ai" ? " workspace-tool--ai" : ""}`}
                onClick={() => {
                  setActiveTool(tool.id);
                  setNotice(tool.id === "cursor" ? null : `${tool.label} tools are coming soon.`);
                }}
                type="button"
              >
                <HugeiconsIcon icon={tool.icon} size={18} strokeWidth={1.8} />
                <span>{tool.label}</span>
              </button>
            </WorkspaceTooltip>
          ))}
          <span className="workspace-tools-divider" />
          <input
            ref={imageInputRef}
            accept="image/*"
            className="workspace-hidden-input"
            onChange={(event) => handleUpload(event.target.files?.[0])}
            type="file"
          />
          <input
            ref={fileInputRef}
            className="workspace-hidden-input"
            onChange={(event) => handleUpload(event.target.files?.[0])}
            type="file"
          />
          <WorkspaceTooltip label="Choose an image to add to this page — coming soon">
            <button
              className="workspace-tool"
              onClick={() => imageInputRef.current?.click()}
              type="button"
            >
              <HugeiconsIcon icon={ImageAdd01Icon} size={18} strokeWidth={1.8} />
              <span>Image upload</span>
            </button>
          </WorkspaceTooltip>
          <WorkspaceTooltip label="Choose a file to attach — coming soon">
            <button
              className="workspace-tool"
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              <HugeiconsIcon icon={FileAddIcon} size={18} strokeWidth={1.8} />
              <span>File upload</span>
            </button>
          </WorkspaceTooltip>
        </nav>

        <div className="workspace-header-right">
          <div className="workspace-zoom-control" aria-label="Zoom controls">
            <WorkspaceTooltip label="Zoom out">
              <button
                aria-label="Zoom out"
                className="workspace-icon-button"
                disabled={zoom <= 60}
                onClick={() => setZoom((value) => Math.max(60, value - 10))}
                type="button"
              >
                <HugeiconsIcon icon={ZoomOutAreaIcon} size={17} strokeWidth={1.8} />
              </button>
            </WorkspaceTooltip>
            <span>{zoom}%</span>
            <WorkspaceTooltip label="Zoom in">
              <button
                aria-label="Zoom in"
                className="workspace-icon-button"
                disabled={zoom >= 140}
                onClick={() => setZoom((value) => Math.min(140, value + 10))}
                type="button"
              >
                <HugeiconsIcon icon={ZoomInAreaIcon} size={17} strokeWidth={1.8} />
              </button>
            </WorkspaceTooltip>
          </div>
          <WorkspaceTooltip label="Add a new page to this notebook">
            <button
              className="workspace-add-page"
              onClick={() => addPage()}
              type="button"
            >
              <HugeiconsIcon icon={Add01Icon} size={17} strokeWidth={1.9} />
              <span>New page</span>
            </button>
          </WorkspaceTooltip>
          <WorkspaceTooltip label="Copy a shareable workspace link">
            <button
              className="workspace-share"
              onClick={() => void shareNotebook()}
              type="button"
            >
              <HugeiconsIcon icon={Share08Icon} size={17} strokeWidth={1.8} />
              <span>Share</span>
            </button>
          </WorkspaceTooltip>
          <DropdownMenu>
            <WorkspaceTooltip label="More workspace options">
              <DropdownMenuTrigger
                aria-label="More workspace options"
                className="workspace-icon-button"
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} size={20} strokeWidth={1.8} />
              </DropdownMenuTrigger>
            </WorkspaceTooltip>
            <DropdownMenuContent align="end" className="workspace-menu">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Workspace</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuItem onClick={() => setNotice("Workspace settings are coming soon.")}>
                <HugeiconsIcon icon={Settings01Icon} size={16} />
                Workspace settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void shareNotebook()}>
                <HugeiconsIcon icon={Share08Icon} size={16} />
                Copy workspace link
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className={`workspace-body${sidebarOpen ? "" : " workspace-body--sidebar-closed"}`}>
        {sidebarOpen && (
          <aside className="workspace-sidebar" aria-label="Notebook pages">
            <div className="workspace-sidebar-heading">
              <div>
                <span className="workspace-sidebar-eyebrow">PAGES</span>
                <span className="workspace-page-count">
                  {pages.length} {pages.length === 1 ? "page" : "pages"}
                </span>
              </div>
              <WorkspaceTooltip label="Add a page boiz">
                <button
                  aria-label="Add page"
                  className="workspace-sidebar-add"
                  onClick={() => addPage()}
                  type="button"
                >
                  <HugeiconsIcon icon={Add01Icon} size={17} strokeWidth={1.8} />
                </button>
              </WorkspaceTooltip>
            </div>

            <div className="workspace-page-list">
              {pages.map((page, index) => (
                <div className="workspace-page-item" key={page.id}>
                  <WorkspaceTooltip label={`Go to page ${index + 1}`}>
                    <button
                      aria-current={page.id === activePageId ? "page" : undefined}
                      className={`workspace-page-thumbnail${page.id === activePageId ? " is-active" : ""}`}
                      onClick={() => scrollToPage(page.id)}
                      type="button"
                    >
                      <PageSurface pageNumber={index + 1} template={page.template} thumbnail />
                    </button>
                  </WorkspaceTooltip>
                  <div className="workspace-page-meta">
                    <span>Page {String(index + 1).padStart(2, "0")}</span>
                    <span>{getTemplateName(page.template)}</span>
                  </div>
                  <DropdownMenu>
                    <WorkspaceTooltip label={`Page ${index + 1} options`}>
                      <DropdownMenuTrigger
                        aria-label={`Options for page ${index + 1}`}
                        className="workspace-page-menu-trigger"
                      >
                        <HugeiconsIcon icon={MoreHorizontalIcon} size={18} strokeWidth={1.8} />
                      </DropdownMenuTrigger>
                    </WorkspaceTooltip>
                    <DropdownMenuContent align="end" className="workspace-menu">
                      <DropdownMenuItem onClick={() => addPage(undefined, page.id)}>
                        <HugeiconsIcon icon={Add01Icon} size={16} />
                        Add page after
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => duplicatePage(page)}>
                        <HugeiconsIcon icon={Copy01Icon} size={16} />
                        Duplicate page
                      </DropdownMenuItem>
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                          <HugeiconsIcon icon={Settings01Icon} size={16} />
                          Change template
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="workspace-template-menu">
                          {NOTEBOOK_TEMPLATES.map((template) => (
                            <DropdownMenuItem
                              key={template.id}
                              onClick={() => changePageTemplate(page.id, template.id)}
                            >
                              {page.template === template.id ? (
                                <HugeiconsIcon icon={CheckmarkCircle01Icon} size={16} />
                              ) : (
                                <span className="workspace-menu-icon-spacer" />
                              )}
                              {template.name}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="workspace-delete-page"
                        onClick={() => deletePage(page.id)}
                      >
                        <HugeiconsIcon icon={Delete02Icon} size={16} />
                        Delete page
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>

            <WorkspaceTooltip label="Add a page to this notebook">
              <button className="workspace-sidebar-new-page" onClick={() => addPage()} type="button">
                <HugeiconsIcon icon={Add01Icon} size={16} strokeWidth={1.9} />
                Add page
              </button>
            </WorkspaceTooltip>
          </aside>
        )}

        <section className="workspace-stage" aria-label="Notebook workspace">
          <div className="workspace-stage-label">
            <span>{notebook.name}</span>
            <span className="workspace-stage-dot" />
            <span>{pages.length} {pages.length === 1 ? "page" : "pages"}</span>
          </div>
          <div className="workspace-pages-scroll">
            <div className="workspace-pages-stack" style={{ "--workspace-zoom": zoom / 100 } as React.CSSProperties}>
              {pages.map((page, index) => (
                <WorkspaceTooltip key={page.id} label={`Select page ${index + 1}`}>
                  <div
                    className={`workspace-page-frame${page.id === activePageId ? " is-active" : ""}`}
                    id={`workspace-page-${page.id}`}
                    onClick={() => setActivePageId(page.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select page ${index + 1}`}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setActivePageId(page.id);
                      }
                    }}
                  >
                    <PageSurface pageNumber={index + 1} template={page.template} />
                  </div>
                </WorkspaceTooltip>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="workspace-drawing-toolbar" aria-label="Drawing tools placeholder">
        <span className="workspace-drawing-label">DRAW</span>
        <span className="workspace-drawing-divider" />
        <WorkspaceTooltip label="Pen tool — coming soon">
          <button aria-label="Pen tool coming soon" className="workspace-drawing-tool is-selected" aria-disabled="true" type="button">
            <HugeiconsIcon icon={PenTool01Icon} size={19} strokeWidth={1.8} />
          </button>
        </WorkspaceTooltip>
        <WorkspaceTooltip label="Pencil tool — coming soon">
          <button aria-label="Pencil tool coming soon" className="workspace-drawing-tool" aria-disabled="true" type="button">
            <HugeiconsIcon icon={PencilEdit01Icon} size={19} strokeWidth={1.8} />
          </button>
        </WorkspaceTooltip>
        <WorkspaceTooltip label="Eraser tool — coming soon">
          <button aria-label="Eraser tool coming soon" className="workspace-drawing-tool" aria-disabled="true" type="button">
            <HugeiconsIcon icon={Eraser01Icon} size={19} strokeWidth={1.8} />
          </button>
        </WorkspaceTooltip>
        <span className="workspace-drawing-divider" />
        <WorkspaceTooltip label="Undo — coming soon">
          <button aria-label="Undo coming soon" className="workspace-drawing-tool" aria-disabled="true" type="button">
            <HugeiconsIcon icon={Undo02Icon} size={18} strokeWidth={1.8} />
          </button>
        </WorkspaceTooltip>
        <WorkspaceTooltip label="Redo — coming soon">
          <button aria-label="Redo coming soon" className="workspace-drawing-tool" aria-disabled="true" type="button">
            <HugeiconsIcon icon={Redo02Icon} size={18} strokeWidth={1.8} />
          </button>
        </WorkspaceTooltip>
      </div>

      {notice && (
        <div className="workspace-notice" role="status">
          {notice}
          <WorkspaceTooltip label="Dismiss message">
            <button aria-label="Dismiss message" onClick={() => setNotice(null)} type="button">
              <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} />
            </button>
          </WorkspaceTooltip>
        </div>
      )}
    </main>
    </TooltipProvider>
  );
}

export { NotebookWorkspaceEditor as NotebookWorkspace } from "@/components/notebook-workspace-editor";
