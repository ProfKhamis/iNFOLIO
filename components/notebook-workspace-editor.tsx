"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import katex from "katex";
import {
  ArrowLeft01Icon,
  Cancel01Icon,
  Copy01Icon,
  Delete02Icon,
  MoreHorizontalIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  Redo02Icon,
  Share08Icon,
  Undo02Icon,
  ZoomInAreaIcon,
  ZoomOutAreaIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown, ArrowRight, ArrowUp, Code2, Copy, Hand, ImagePlus, Link2, List, ListChecks, ListOrdered,
  MousePointer2, Paperclip, Plus, Shapes, StickyNote, Table2, Trash2, Type,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { NOTEBOOK_TEMPLATES } from "@/lib/notebook-options";

type ElementKind = "text" | "sticky" | "shape" | "image" | "file" | "link" | "table" | "code" | "equation" | "list" | "ordered-list" | "checklist";
type Element = { id: string; kind: ElementKind; x: number; y: number; width: number; height: number; data: Record<string, unknown> };
type Page = { id: string; template: string; elements: Element[] };
type Props = { notebook: { id: number; name: string; template: string } };
type Drag =
  | { kind: "move"; pageId: string; x: number; y: number; items: Array<{ id: string; x: number; y: number; width: number; height: number }> }
  | { kind: "resize"; pageId: string; id: string; x: number; y: number; originX: number; originY: number; width: number; height: number }
  | { kind: "shape" | "lasso"; pageId: string; x: number; y: number; endX: number; endY: number }
  | { kind: "pan"; x: number; y: number; scrollX: number; scrollY: number };

const COLORS = ["#fff2a8", "#ffd9df", "#d9f3e5", "#dce9ff", "#eadfff"];
const TEXT_COLORS = ["#292a38", "#6658b4", "#1a9db7", "#df4969", "#e7a91b", "#25a879"];
const initialPage: Page = { id: "initial-page", template: "blank", elements: [] };
const text = (element: Element, key: string, fallback = "") =>
  typeof element.data[key] === "string" ? element.data[key] as string : fallback;

function Tip({ label, children }: { label: string; children: React.ReactElement }) {
  return <Tooltip><TooltipTrigger render={children} /><TooltipContent>{label}</TooltipContent></Tooltip>;
}

function getEmbed(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(parsed.pathname.slice(1))}`;
    if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(parsed.hostname)) {
      const id = parsed.searchParams.get("v") ?? parsed.pathname.match(/^\/embed\/([\w-]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (["vimeo.com", "www.vimeo.com"].includes(parsed.hostname)) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch { return null; }
  return null;
}

function isImageUrl(url: string) {
  try { return /\.(avif|gif|jpe?g|png|webp)$/i.test(new URL(url).pathname); } catch { return false; }
}

function isSafePreviewImageUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  const body = await response.text();
  if (!body) return {};
  try {
    const value: unknown = JSON.parse(body);
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

function Contents({ item, onEdit, onCheckpoint, onCheck }: {
  item: Element; onEdit: (key: string, value: unknown) => void; onCheckpoint: () => void; onCheck: (index: number) => void;
}) {
  const size = text(item, "size", "medium");
  const fontSize = size === "small" ? 16 : size === "large" ? 30 : 22;
  const field = (key: string, fallback = "") => (
    <textarea
      aria-label={item.kind === "code" ? "Code block" : item.kind === "sticky" ? "Sticky note text" : "Text"}
      className={`workspace-editable-content${item.kind === "code" ? " workspace-code-content" : ""}`}
      onChange={(event) => onEdit(key, event.target.value)}
      onFocus={onCheckpoint}
      style={item.kind === "text" ? {
        color: text(item, "color", "#292a38"),
        fontSize: `${fontSize}px`,
      } : undefined}
      value={text(item, key, fallback)}
    />
  );
  if (item.kind === "shape") {
    const variant = text(item, "variant", "rectangle");
    const stroke = text(item, "stroke", "#6658b4");
    return (
      <svg className="workspace-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {variant === "ellipse"
          ? <ellipse cx="50" cy="50" rx="47" ry="47" fill="rgba(102,88,180,.12)" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          : variant === "line" || variant === "arrow"
            ? <line x1={item.data.reverseX === true ? 95 : 5} y1={item.data.reverseY === true ? 95 : 5} x2={item.data.reverseX === true ? 5 : 95} y2={item.data.reverseY === true ? 5 : 95} stroke={stroke} strokeWidth="2" markerEnd={variant === "arrow" ? "url(#workspace-arrow-head)" : undefined} vectorEffect="non-scaling-stroke" />
            : <rect x="2" y="2" width="96" height="96" rx="2" fill="rgba(102,88,180,.12)" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        <defs><marker id="workspace-arrow-head" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill={stroke} /></marker></defs>
      </svg>
    );
  }
  const isImage = item.kind === "image" ||
    (item.kind === "file" && text(item, "type").startsWith("image/"));
  if (isImage) return <Image alt={text(item, "name", "Uploaded image")} className="workspace-element-image" fill sizes="(max-width:700px) 60vw, 40vw" src={text(item, "url")} unoptimized />;
  if (item.kind === "file") return (
    <a className="workspace-file-card" href={text(item, "url")} onClick={(event) => event.stopPropagation()}>
      <span className="workspace-file-icon"><Code2 size={18} /></span><span className="workspace-file-name">{text(item, "name", "Download file")}</span><span className="workspace-file-download">Download</span>
    </a>
  );
  if (item.kind === "link") {
    const url = text(item, "url");
    const video = getEmbed(url);
    if (video) return <div className="workspace-video-preview"><iframe allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" src={video} title={text(item, "title", "Video preview")} /></div>;
    if (isImageUrl(url)) return <a className="workspace-image-link-preview" href={url} onClick={(event) => event.stopPropagation()} rel="noreferrer" target="_blank"><Image alt={text(item, "title", "Linked image")} fill sizes="(max-width:700px) 60vw, 40vw" src={url} unoptimized /></a>;
    const image = text(item, "image");
    const previewImage = isSafePreviewImageUrl(image) ? image : "";
    return (
      <a className="workspace-link-preview-card" href={url} onClick={(event) => event.stopPropagation()} rel="noreferrer" target="_blank">
        {previewImage
          ? <div className="workspace-link-preview-image"><Image alt="" fill sizes="(max-width:700px) 30vw, 20vw" src={previewImage} unoptimized /></div>
          : <div className="workspace-link-preview-placeholder"><Link2 size={23} /></div>}
        <span className="workspace-link-preview-copy">
          <span className="workspace-link-preview-site">{text(item, "siteName", "Website")}</span>
          <strong>{text(item, "title", url)}</strong>
          {text(item, "description") && <span className="workspace-link-preview-description">{text(item, "description")}</span>}
          <small>{url}</small>
        </span>
        <ArrowRight className="workspace-link-preview-arrow" size={16} />
      </a>
    );
  }
  if (item.kind === "table") {
    const rows = Array.isArray(item.data.rows) ? item.data.rows as string[][] : [["Heading", "Heading", "Heading"], ["Cell", "Cell", "Cell"], ["Cell", "Cell", "Cell"]];
    return <div className="workspace-table-wrap"><table className="workspace-inserted-table"><tbody>{rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><input aria-label={`Table row ${r + 1}, column ${c + 1}`} onChange={(event) => { const next = rows.map((current) => [...current]); next[r][c] = event.target.value; onEdit("rows", next); }} onFocus={onCheckpoint} value={cell} /></td>)}</tr>)}</tbody></table></div>;
  }
  if (item.kind === "equation") {
    const equation = text(item, "content", "E = mc^2");
    const html = katex.renderToString(equation, { throwOnError: false, displayMode: true, trust: false });
    return <div className="workspace-equation"><div aria-label={`Equation: ${equation}`} dangerouslySetInnerHTML={{ __html: html }} /><input aria-label="Edit equation" onChange={(event) => onEdit("content", event.target.value)} onFocus={onCheckpoint} value={equation} /></div>;
  }
  if (item.kind === "checklist" || item.kind === "list" || item.kind === "ordered-list") {
    const items = Array.isArray(item.data.items) ? item.data.items as string[] : ["List item", "List item"];
    if (item.kind === "checklist") {
      const checked = Array.isArray(item.data.checked) ? item.data.checked as boolean[] : [];
      return <div className="workspace-checklist">{items.map((entry, index) => <label key={index}><input checked={checked[index] === true} onChange={() => onCheck(index)} type="checkbox" /><input aria-label={`Checklist item ${index + 1}`} onChange={(event) => { const next = [...items]; next[index] = event.target.value; onEdit("items", next); }} onFocus={onCheckpoint} value={entry} /></label>)}</div>;
    }
    const Tag = item.kind === "ordered-list" ? "ol" : "ul";
    return <Tag className="workspace-list">{items.map((entry, index) => <li key={index}><input aria-label={`List item ${index + 1}`} onChange={(event) => { const next = [...items]; next[index] = event.target.value; onEdit("items", next); }} onFocus={onCheckpoint} value={entry} /></li>)}</Tag>;
  }
  return field("content", item.kind === "sticky" ? "Your note…" : "");
}

export function NotebookWorkspaceEditor({ notebook }: Props) {
  const [pages, setPages] = React.useState<Page[]>([{ ...initialPage, template: notebook.template }]);
  const [activePageId, setActivePageId] = React.useState(initialPage.id);
  const [tool, setTool] = React.useState<"select" | "hand" | "lasso" | "text" | "sticky" | "shape">("select");
  const [shape, setShape] = React.useState("rectangle");
  const [stickyColor, setStickyColor] = React.useState(COLORS[0]);
  const [zoom, setZoom] = React.useState(100);
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState("loading");
  const [ready, setReady] = React.useState(false);
  const [space, setSpace] = React.useState(false);
  const [canUndo, setCanUndo] = React.useState(false);
  const [canRedo, setCanRedo] = React.useState(false);
  const [preview, setPreview] = React.useState<{ pageId: string; kind: "shape" | "lasso"; x: number; y: number; width: number; height: number } | null>(null);
  const pagesRef = React.useRef(pages);
  const selectedRef = React.useRef(selected);
  const drag = React.useRef<Drag | null>(null);
  const undoStack = React.useRef<Page[][]>([]);
  const redoStack = React.useRef<Page[][]>([]);
  const copied = React.useRef<Element[]>([]);
  const version = React.useRef(0);
  const saving = React.useRef<Promise<boolean>>(Promise.resolve(true));
  const failedLoad = React.useRef(false);
  const scroll = React.useRef<HTMLDivElement>(null);
  const imageInput = React.useRef<HTMLInputElement>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const activePage = pages.find((page) => page.id === activePageId) ?? pages[0];
  const selectedSet = React.useMemo(() => new Set(selected), [selected]);
  const contextualItem = selected.length === 1 ? activePage?.elements.find((item) => item.id === selected[0]) : undefined;

  React.useEffect(() => { pagesRef.current = pages; }, [pages]);
  React.useEffect(() => { selectedRef.current = selected; }, [selected]);
  function checkpoint() {
    undoStack.current = [...undoStack.current.slice(-99), structuredClone(pagesRef.current)];
    redoStack.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }
  function commit(next: Page[], history = true) {
    if (!ready) {
      setNotice("Workspace content is unavailable until it has loaded successfully.");
      return;
    }
    if (history) checkpoint();
    pagesRef.current = next;
    setPages(next);
    version.current += 1;
    setStatus(failedLoad.current ? "error" : "saving");
  }

  React.useEffect(() => {
    let active = true;
    fetch(`/api/notebooks/${notebook.id}/pages`, { cache: "no-store" }).then(async (response) => {
      const result = await readResponse(response);
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `Workspace pages could not be loaded (${response.status}).`);
      if (!active) return;
      const restoredPages = Array.isArray(result.pages) ? result.pages as Page[] : [];
      const restored = restoredPages.length ? restoredPages : [{ id: crypto.randomUUID(), template: notebook.template, elements: [] }];
      pagesRef.current = restored;
      setPages(restored);
      setActivePageId(restored[0].id);
      setStatus("saved");
      setReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      failedLoad.current = true;
      setStatus("error");
      setNotice(error instanceof Error ? error.message : "Workspace pages could not be loaded.");
    });
    return () => { active = false; };
  }, [notebook.id, notebook.template]);

  React.useEffect(() => {
    if (!ready || failedLoad.current) return;
    const savedVersion = version.current;
    const timer = window.setTimeout(() => {
      const snapshot = structuredClone(pagesRef.current);
      const request = saving.current.then(async () => {
        setStatus("saving");
        const response = await fetch(`/api/notebooks/${notebook.id}/pages`, {
          method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ pages: snapshot }),
        });
        const result = await readResponse(response);
        if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `Workspace changes could not be saved (${response.status}).`);
        return true;
      });
      saving.current = request.catch((error: unknown) => {
        if (savedVersion === version.current) {
          setStatus("error");
          setNotice(error instanceof Error ? error.message : "Workspace changes could not be saved.");
        }
        return false;
      });
      void saving.current.then((saved) => { if (saved && savedVersion === version.current) setStatus("saved"); });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [notebook.id, pages, ready]);

  function undo() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(structuredClone(pagesRef.current));
    commit(previous, false);
    setSelected([]);
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(true);
  }
  function redo() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(structuredClone(pagesRef.current));
    commit(next, false);
    setSelected([]);
    setCanUndo(true);
    setCanRedo(redoStack.current.length > 0);
  }
  function editElement(pageId: string, id: string, updates: Partial<Element>, history = true) {
    commit(pagesRef.current.map((page) => page.id === pageId
      ? { ...page, elements: page.elements.map((item) => item.id === id ? { ...item, ...updates } : item) }
      : page), history);
  }
  function editData(pageId: string, item: Element, key: string, value: unknown) {
    editElement(pageId, item.id, { data: { ...item.data, [key]: value } }, false);
  }
  function updateElementData(pageId: string, item: Element, key: string, value: unknown) {
    checkpoint();
    editData(pageId, item, key, value);
  }
  function addElement(pageId: string, kind: ElementKind, data: Record<string, unknown>, x = 8, y = 18, width = 42, height = 14) {
    if (!ready) return;
    const page = pagesRef.current.find((entry) => entry.id === pageId);
    if (!page) return;
    const item = { id: crypto.randomUUID(), kind, data, x: Math.max(0, Math.min(100 - width, x)), y: Math.max(0, Math.min(100 - height, y)), width, height };
    commit(pagesRef.current.map((entry) => entry.id === pageId ? { ...entry, elements: [...entry.elements, item] } : entry));
    setSelected([item.id]);
  }
  function deleteSelected() {
    if (!selectedRef.current.length) return;
    const ids = new Set(selectedRef.current);
    commit(pagesRef.current.map((page) => ({ ...page, elements: page.elements.filter((item) => !ids.has(item.id)) })));
    setSelected([]);
  }
  function duplicateElement(pageId: string, item: Element) {
    const copy = {
      ...structuredClone(item),
      id: crypto.randomUUID(),
      x: Math.min(100 - item.width, item.x + 3),
      y: Math.min(100 - item.height, item.y + 3),
    };
    commit(pagesRef.current.map((page) => page.id === pageId
      ? { ...page, elements: [...page.elements, copy] }
      : page));
    setSelected([copy.id]);
  }
  function moveLayer(pageId: string, itemId: string, direction: "forward" | "backward") {
    const page = pagesRef.current.find((entry) => entry.id === pageId);
    if (!page) return;
    const index = page.elements.findIndex((item) => item.id === itemId);
    const target = direction === "forward" ? index + 1 : index - 1;
    if (index < 0 || target < 0 || target >= page.elements.length) return;
    const elements = [...page.elements];
    [elements[index], elements[target]] = [elements[target], elements[index]];
    commit(pagesRef.current.map((entry) => entry.id === pageId ? { ...entry, elements } : entry));
  }
  function paste() {
    if (!copied.current.length) return;
    const items = copied.current.map((item) => ({ ...structuredClone(item), id: crypto.randomUUID(), x: Math.min(100 - item.width, item.x + 3), y: Math.min(100 - item.height, item.y + 3) }));
    commit(pagesRef.current.map((page) => page.id === activePageId ? { ...page, elements: [...page.elements, ...items] } : page));
    setSelected(items.map((item) => item.id));
  }
  React.useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const editing = event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
      const interactive = isInteractiveTarget(event.target);
      const command = event.metaKey || event.ctrlKey;
      if (command && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (!editing && command && event.key.toLowerCase() === "c") {
        copied.current = structuredClone(pagesRef.current.flatMap((page) => page.elements).filter((item) => selectedRef.current.includes(item.id)));
        if (copied.current.length) event.preventDefault();
        return;
      }
      if (!editing && command && event.key.toLowerCase() === "v" && copied.current.length) { event.preventDefault(); paste(); return; }
      if (event.code === "Space" && !interactive) { event.preventDefault(); setSpace(true); return; }
      if (editing || interactive || command || event.altKey) return;
      switch (event.key.toLowerCase()) {
        case "v": setTool("select"); break;
        case "h": setTool("hand"); break;
        case "l": setTool("lasso"); break;
        case "t": setTool("text"); break;
        case "n": setTool("sticky"); break;
        case "s": setTool("shape"); setShape("rectangle"); break;
        case "delete": case "backspace": deleteSelected(); break;
        case "escape": setTool("select"); setSelected([]); break;
      }
    }
    function keyup(event: KeyboardEvent) { if (event.code === "Space") setSpace(false); }
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    return () => { window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); };
  });

  function selectPage(id: string) {
    setActivePageId(id);
    setSelected([]);
    document.getElementById(`workspace-page-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function addPage(afterId?: string) {
    if (!ready) return;
    const page: Page = { id: crypto.randomUUID(), template: activePage?.template ?? "blank", elements: [] };
    const next = [...pagesRef.current];
    const index = afterId ? next.findIndex((entry) => entry.id === afterId) + 1 : next.length;
    next.splice(index, 0, page);
    commit(next);
    setTimeout(() => selectPage(page.id), 30);
  }
  function duplicatePage(page: Page) {
    if (!ready) return;
    const copy = { ...page, id: crypto.randomUUID(), elements: page.elements.map((item) => ({ ...structuredClone(item), id: crypto.randomUUID() })) };
    const next = [...pagesRef.current];
    next.splice(next.findIndex((entry) => entry.id === page.id) + 1, 0, copy);
    commit(next);
    setTimeout(() => selectPage(copy.id), 30);
  }
  function removePage(page: Page) {
    if (!ready) return;
    if (pagesRef.current.length === 1) { setNotice("A notebook needs at least one page. Add a page before deleting this one."); return; }
    const index = pagesRef.current.findIndex((entry) => entry.id === page.id);
    const next = pagesRef.current.filter((entry) => entry.id !== page.id);
    commit(next);
    if (activePageId === page.id) setTimeout(() => selectPage(next[Math.max(0, index - 1)].id), 30);
  }

  async function insert(kind: "table" | "link" | "code" | "equation" | "list" | "ordered-list" | "checklist") {
    if (kind === "link") {
      const entered = window.prompt("Paste a web link");
      if (!entered) return;
      let url: URL;
      try {
        url = new URL(entered.trim());
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        setNotice("Enter a valid http or https link.");
        return;
      }

      const link = url.toString();
      if (getEmbed(link) || isImageUrl(link)) {
        addElement(activePageId, kind, { url: link, title: url.hostname }, 8, 18, 54, 34);
        return;
      }

      setNotice("Loading link preview…");
      try {
        const response = await fetch("/api/link-preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url: link }),
        });
        const result = await readResponse(response);
        const rawPreview = result.preview;
        if (
          !response.ok ||
          !isRecord(rawPreview) ||
          typeof rawPreview.title !== "string" ||
          typeof rawPreview.description !== "string" ||
          typeof rawPreview.siteName !== "string"
        ) {
          throw new Error(typeof result.error === "string" ? result.error : "The link preview could not be loaded.");
        }

        const data: Record<string, unknown> = {
          url: link,
          title: rawPreview.title,
          description: rawPreview.description,
          siteName: rawPreview.siteName,
        };
        if (typeof rawPreview.image === "string" && isSafePreviewImageUrl(rawPreview.image)) {
          data.image = rawPreview.image;
        }
        addElement(activePageId, kind, data, 8, 18, 54, 34);
        setNotice(null);
      } catch (error) {
        addElement(activePageId, kind, { url: link, title: url.hostname }, 8, 18, 54, 13);
        const reason = error instanceof Error ? error.message : "The link preview could not be loaded.";
        setNotice(`Link added without a preview. ${reason}`);
      }
      return;
    }
    if (kind === "table") addElement(activePageId, kind, { rows: [["Heading", "Heading", "Heading"], ["Cell", "Cell", "Cell"], ["Cell", "Cell", "Cell"]] }, 8, 18, 78, 28);
    else if (kind === "code") addElement(activePageId, kind, { content: "" }, 8, 18, 64, 24);
    else if (kind === "equation") addElement(activePageId, kind, { content: "E = mc^2" }, 8, 18, 64, 18);
    else addElement(activePageId, kind, { items: kind === "checklist" ? ["To-do item", "To-do item"] : ["List item", "List item"], ...(kind === "checklist" ? { checked: [] } : {}) }, 8, 18, 48, 21);
  }
  async function upload(file: File | undefined, kind: "image" | "file") {
    if (!file) return;
    if (!ready) {
      setNotice("Workspace content is unavailable until it has loaded successfully.");
      return;
    }
    setNotice("Uploading…");
    const body = new FormData();
    body.set("file", file);
    try {
      const response = await fetch(`/api/notebooks/${notebook.id}/assets`, { method: "POST", body });
      const result = await readResponse(response);
      const rawAsset = result.asset;
      const asset = isRecord(rawAsset) &&
        typeof rawAsset.name === "string" &&
        typeof rawAsset.type === "string" &&
        typeof rawAsset.url === "string" &&
        typeof rawAsset.key === "string"
        ? { name: rawAsset.name, type: rawAsset.type, url: rawAsset.url, key: rawAsset.key }
        : null;
      if (!response.ok || !asset) throw new Error(typeof result.error === "string" ? result.error : `The file could not be uploaded (${response.status}).`);
      if (kind === "image") addElement(activePageId, kind, asset, 12, 16, 40, 30);
      else addElement(activePageId, kind, asset, 12, 16, 48, 12);
      setNotice(null);
    } catch (error) { setNotice(error instanceof Error ? error.message : "The file could not be uploaded."); }
    finally { if (imageInput.current) imageInput.current.value = ""; if (fileInput.current) fileInput.current.value = ""; }
  }
  async function share() {
    try { await navigator.clipboard.writeText(location.href); setNotice("Workspace link copied to clipboard."); }
    catch { setNotice("The workspace link could not be copied. Copy it from your browser."); }
  }

  function point(event: React.PointerEvent, canvas: HTMLElement) {
    const rect = canvas.getBoundingClientRect();
    return { x: Math.round(Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100))), y: Math.round(Math.max(0, Math.min(100, (event.clientY - rect.top) / rect.height * 100))) };
  }
  function pointerDown(event: React.PointerEvent<HTMLDivElement>, page: Page) {
    if (event.button !== 0 || !ready) return;
    const canvas = event.currentTarget;
    const pos = point(event, canvas);
    if (space || tool === "hand") {
      if (!scroll.current) return;
      drag.current = { kind: "pan", x: event.clientX, y: event.clientY, scrollX: scroll.current.scrollLeft, scrollY: scroll.current.scrollTop };
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    } else if (tool === "text") { addElement(page.id, "text", { content: "", size: "medium", color: "#292a38" }, pos.x, pos.y, 30, 12); setTool("select"); }
    else if (tool === "sticky") { addElement(page.id, "sticky", { content: "Your note…", color: stickyColor }, pos.x, pos.y, 25, 22); setTool("select"); }
    else if (tool === "shape" || tool === "lasso") {
      drag.current = { kind: tool, pageId: page.id, x: pos.x, y: pos.y, endX: pos.x, endY: pos.y };
      canvas.setPointerCapture(event.pointerId);
      setPreview({ pageId: page.id, kind: tool, x: pos.x, y: pos.y, width: 0, height: 0 });
    } else setSelected([]);
  }
  function pointerMove(event: React.PointerEvent<HTMLDivElement>, page: Page) {
    const session = drag.current;
    if (!session) return;
    if (session.kind === "pan") {
      if (scroll.current) {
        scroll.current.scrollLeft = session.scrollX - event.clientX + session.x;
        scroll.current.scrollTop = session.scrollY - event.clientY + session.y;
      }
      return;
    }
    if (session.pageId !== page.id) return;
    const pos = point(event, event.currentTarget);
    if (session.kind === "shape" || session.kind === "lasso") {
      session.endX = pos.x; session.endY = pos.y;
      setPreview({ pageId: page.id, kind: session.kind, x: Math.min(session.x, pos.x), y: Math.min(session.y, pos.y), width: Math.abs(pos.x - session.x), height: Math.abs(pos.y - session.y) });
      return;
    }
    if (session.kind !== "move" && session.kind !== "resize") return;
    const dx = pos.x - session.x; const dy = pos.y - session.y;
    if (session.kind === "move") {
      const positions = new Map(session.items.map((item) => [item.id, item]));
      const next = pagesRef.current.map((entry) => entry.id === page.id ? {
        ...entry,
        elements: entry.elements.map((item) => {
          const origin = positions.get(item.id);
          return origin ? {
            ...item,
            x: Math.max(0, Math.min(100 - item.width, origin.x + dx)),
            y: Math.max(0, Math.min(100 - item.height, origin.y + dy)),
          } : item;
        }),
      } : entry);
      commit(next, false);
      return;
    }
    editElement(page.id, session.id, {
      width: Math.max(3, Math.min(100 - session.originX, session.width + dx)),
      height: Math.max(3, Math.min(100 - session.originY, session.height + dy)),
    }, false);
  }
  function pointerUp(event: React.PointerEvent<HTMLDivElement>, page: Page) {
    const session = drag.current;
    if (!session) return;
    drag.current = null;
    if (session.kind === "pan") return;
    if (session.pageId !== page.id) return;
    if (session.kind === "shape") {
      addElement(page.id, "shape", { variant: shape, reverseX: session.endX < session.x, reverseY: session.endY < session.y }, Math.min(session.x, session.endX), Math.min(session.y, session.endY), Math.max(3, Math.abs(session.endX - session.x)), Math.max(3, Math.abs(session.endY - session.y)));
    } else if (session.kind === "lasso") {
      const left = Math.min(session.x, session.endX), right = Math.max(session.x, session.endX);
      const top = Math.min(session.y, session.endY), bottom = Math.max(session.y, session.endY);
      setSelected(page.elements.filter((item) => item.x < right && item.x + item.width > left && item.y < bottom && item.y + item.height > top).map((item) => item.id));
    }
    setPreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function beginItemDrag(event: React.PointerEvent<HTMLDivElement>, page: Page, item: Element) {
    if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "A"].includes(event.target.tagName)) {
      if (event.target.tagName === "TEXTAREA" && !selectedRef.current.includes(item.id) && tool === "select") {
        event.stopPropagation();
        setSelected(event.shiftKey ? [...new Set([...selectedRef.current, item.id])] : [item.id]);
        return;
      }
      event.stopPropagation();
      return;
    }
    if (event.button !== 0 || tool !== "select" || space) return;
    event.stopPropagation();
    const nextSelected = event.shiftKey ? [...new Set([...selected, item.id])] : selected.includes(item.id) ? selected : [item.id];
    setSelected(nextSelected);
    const canvas = event.currentTarget.closest("[data-page-canvas]");
    if (!(canvas instanceof HTMLElement)) return;
    const pos = point(event, canvas);
    checkpoint();
    const group = page.elements.filter((entry) => nextSelected.includes(entry.id));
    drag.current = {
      kind: "move",
      pageId: page.id,
      x: pos.x,
      y: pos.y,
      items: group.map((entry) => ({ id: entry.id, x: entry.x, y: entry.y, width: entry.width, height: entry.height })),
    };
    canvas.setPointerCapture(event.pointerId);
  }
  function resizeDown(event: React.PointerEvent<HTMLButtonElement>, page: Page, item: Element) {
    event.preventDefault(); event.stopPropagation();
    const canvas = event.currentTarget.closest("[data-page-canvas]");
    if (!(canvas instanceof HTMLElement)) return;
    const pos = point(event, canvas);
    checkpoint();
    drag.current = { kind: "resize", pageId: page.id, id: item.id, x: pos.x, y: pos.y, originX: item.x, originY: item.y, width: item.width, height: item.height };
    canvas.setPointerCapture(event.pointerId);
  }

  const tools = [
    { id: "select" as const, label: "Select · V", icon: <MousePointer2 size={17} /> },
    { id: "hand" as const, label: "Hand · H", icon: <Hand size={17} /> },
    { id: "lasso" as const, label: "Lasso · L", icon: <span className="workspace-lasso-icon">◌</span> },
    { id: "text" as const, label: "Text · T", icon: <Type size={17} /> },
    { id: "sticky" as const, label: "Sticky · N", icon: <StickyNote size={17} /> },
  ];

  return (
    <TooltipProvider delay={350}>
      <main className="notebook-workspace">
        <header className="workspace-header">
          <div className="workspace-header-left">
            <Tip label="Back to your notebooks"><Link className="workspace-back" href="/notebooks" aria-label="Back to notebooks"><HugeiconsIcon icon={ArrowLeft01Icon} size={19} /></Link></Tip>
            <span className="workspace-header-divider" />
            <Tip label={sidebarOpen ? "Hide page sidebar" : "Show page sidebar"}><button aria-label="Toggle page sidebar" className="workspace-icon-button workspace-sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} type="button"><HugeiconsIcon icon={sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon} size={19} /></button></Tip>
            <span className="workspace-header-divider workspace-title-divider" />
            <h1 className="workspace-notebook-name" title={notebook.name}>{notebook.name}</h1>
          </div>
          <nav className="workspace-tools" aria-label="Notebook tools">
            {tools.map((entry) => <Tip key={entry.id} label={entry.label}><button aria-label={entry.label} aria-pressed={tool === entry.id} className={`workspace-tool${tool === entry.id ? " is-active" : ""}`} onClick={() => setTool(entry.id)} type="button">{entry.icon}<span>{entry.label}</span></button></Tip>)}
            <DropdownMenu>
              <Tip label="Shapes · S"><DropdownMenuTrigger aria-label="Shapes" className={`workspace-tool${tool === "shape" ? " is-active" : ""}`} onClick={() => setTool("shape")}><Shapes size={17} /><span>Shapes</span></DropdownMenuTrigger></Tip>
              <DropdownMenuContent className="workspace-menu">{["rectangle", "ellipse", "line", "arrow"].map((item) => <DropdownMenuItem key={item} onClick={() => { setShape(item); setTool("shape"); }}>{item[0].toUpperCase() + item.slice(1)}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>
            <span className="workspace-tools-divider" />
            <input ref={imageInput} accept="image/jpeg,image/png,image/webp" className="workspace-hidden-input" onChange={(event) => void upload(event.target.files?.[0], "image")} type="file" />
            <input ref={fileInput} className="workspace-hidden-input" onChange={(event) => void upload(event.target.files?.[0], "file")} type="file" />
            <Tip label="Upload image"><button aria-label="Upload image" className="workspace-tool" onClick={() => imageInput.current?.click()} type="button"><ImagePlus size={17} /><span>Image</span></button></Tip>
            <Tip label="Upload file"><button aria-label="Upload file" className="workspace-tool" onClick={() => fileInput.current?.click()} type="button"><Paperclip size={17} /><span>File</span></button></Tip>
            <DropdownMenu>
              <Tip label="Insert content"><DropdownMenuTrigger aria-label="Insert content" className="workspace-insert-trigger"><Plus size={19} /></DropdownMenuTrigger></Tip>
              <DropdownMenuContent align="center" className="workspace-menu">
                <DropdownMenuItem onClick={() => insert("table")}><Table2 size={16} />Table</DropdownMenuItem>
                <DropdownMenuItem onClick={() => insert("link")}><Link2 size={16} />Link or video</DropdownMenuItem>
                <DropdownMenuItem onClick={() => insert("code")}><Code2 size={16} />Code block</DropdownMenuItem>
                <DropdownMenuItem onClick={() => insert("equation")}><span className="workspace-math-icon">∑</span>Equation</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => insert("list")}><List size={16} />List</DropdownMenuItem>
                <DropdownMenuItem onClick={() => insert("ordered-list")}><ListOrdered size={16} />Ordered list</DropdownMenuItem>
                <DropdownMenuItem onClick={() => insert("checklist")}><ListChecks size={16} />Checklist</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => fileInput.current?.click()}><Paperclip size={16} />Upload file</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
          <div className="workspace-header-right">
            <span className={`workspace-save-status workspace-save-status--${status}`} role="status">{status === "loading" ? "Loading…" : status === "saving" ? "Saving…" : status === "error" ? "Not saved" : "Saved"}</span>
            <div className="workspace-zoom-control" aria-label="Zoom controls">
              <Tip label="Zoom out"><button aria-label="Zoom out" className="workspace-icon-button" disabled={zoom <= 60} onClick={() => setZoom(Math.max(60, zoom - 10))} type="button"><HugeiconsIcon icon={ZoomOutAreaIcon} size={17} /></button></Tip>
              <span>{zoom}%</span>
              <Tip label="Zoom in"><button aria-label="Zoom in" className="workspace-icon-button" disabled={zoom >= 140} onClick={() => setZoom(Math.min(140, zoom + 10))} type="button"><HugeiconsIcon icon={ZoomInAreaIcon} size={17} /></button></Tip>
            </div>
            <Tip label="Add a new page to this notebook"><button aria-label="Add new page" className="workspace-add-page" onClick={() => addPage()} type="button"><Plus size={17} /><span>New page</span></button></Tip>
            <Tip label="Copy workspace link"><button className="workspace-share" onClick={() => void share()} type="button"><HugeiconsIcon icon={Share08Icon} size={17} /><span>Share</span></button></Tip>
            <DropdownMenu>
              <Tip label="More workspace options"><DropdownMenuTrigger aria-label="More workspace options" className="workspace-icon-button"><HugeiconsIcon icon={MoreHorizontalIcon} size={20} /></DropdownMenuTrigger></Tip>
              <DropdownMenuContent align="end" className="workspace-menu"><DropdownMenuItem onClick={undo}>Undo</DropdownMenuItem><DropdownMenuItem onClick={redo}>Redo</DropdownMenuItem><DropdownMenuItem onClick={() => void share()}>Copy workspace link</DropdownMenuItem></DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div className={`workspace-body${sidebarOpen ? "" : " workspace-body--sidebar-closed"}`}>
          {sidebarOpen && <aside className="workspace-sidebar" aria-label="Notebook pages">
            <div className="workspace-sidebar-heading"><div><span className="workspace-sidebar-eyebrow">PAGES</span><span className="workspace-page-count">{pages.length} {pages.length === 1 ? "page" : "pages"}</span></div><Tip label="Add a page"><button aria-label="Add page" className="workspace-sidebar-add" onClick={() => addPage()} type="button"><Plus size={17} /></button></Tip></div>
            <div className="workspace-page-list">{pages.map((page, index) => <div className="workspace-page-item" key={page.id}>
              <Tip label={`Go to page ${index + 1}`}><button aria-current={page.id === activePageId ? "page" : undefined} className={`workspace-page-thumbnail${page.id === activePageId ? " is-active" : ""}`} onClick={() => selectPage(page.id)} type="button"><div className={`workspace-paper workspace-paper--${page.template} workspace-paper--thumbnail`} /></button></Tip>
              <div className="workspace-page-meta"><span>Page {String(index + 1).padStart(2, "0")}</span><span>{NOTEBOOK_TEMPLATES.find((entry) => entry.id === page.template)?.name ?? "Blank"}</span></div>
              <DropdownMenu><Tip label={`Page ${index + 1} options`}><DropdownMenuTrigger aria-label={`Options for page ${index + 1}`} className="workspace-page-menu-trigger"><HugeiconsIcon icon={MoreHorizontalIcon} size={18} /></DropdownMenuTrigger></Tip>              <DropdownMenuContent align="end" className="workspace-menu">
                <DropdownMenuItem onClick={() => addPage(page.id)}>Add page after</DropdownMenuItem>
                <DropdownMenuItem onClick={() => duplicatePage(page)}>Duplicate page</DropdownMenuItem>
                <DropdownMenuSub><DropdownMenuSubTrigger>Change template</DropdownMenuSubTrigger><DropdownMenuSubContent className="workspace-template-menu">{NOTEBOOK_TEMPLATES.map((template) => <DropdownMenuItem key={template.id} onClick={() => commit(pagesRef.current.map((entry) => entry.id === page.id ? { ...entry, template: template.id } : entry))}>{template.name}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="workspace-delete-page" onClick={() => removePage(page)}>Delete page</DropdownMenuItem>
              </DropdownMenuContent></DropdownMenu>
            </div>)}</div>
            <button className="workspace-sidebar-new-page" onClick={() => addPage()} type="button"><Plus size={16} />Add page</button>
          </aside>}
          <section className="workspace-stage" aria-label="Notebook workspace">
            <div className="workspace-stage-label"><span>{notebook.name}</span><span className="workspace-stage-dot" /><span>{pages.length} {pages.length === 1 ? "page" : "pages"}</span></div>
            <div className="workspace-pages-scroll" ref={scroll}><div className="workspace-pages-stack" style={{ "--workspace-zoom": zoom / 100 } as React.CSSProperties}>
              {pages.map((page, pageIndex) => <div className={`workspace-page-frame${page.id === activePageId ? " is-active" : ""}`} id={`workspace-page-${page.id}`} key={page.id} role="group" aria-label={`Page ${pageIndex + 1}`}>
                <div className={`workspace-paper workspace-paper--${page.template} workspace-canvas${space || tool === "hand" ? " is-panning" : tool !== "select" ? " is-drawing" : ""}`} data-page-canvas onPointerCancel={() => { drag.current = null; setPreview(null); }} onPointerDown={(event) => pointerDown(event, page)} onPointerMove={(event) => pointerMove(event, page)} onPointerUp={(event) => pointerUp(event, page)}>
                  {!["blank", "lined", "grid", "dotted"].includes(page.template) && <div className="workspace-template-scaffold" aria-hidden="true"><span className="workspace-template-kicker">{NOTEBOOK_TEMPLATES.find((template) => template.id === page.template)?.name.toUpperCase()}</span><span className="workspace-template-heading" /><span className="workspace-template-rule" /><span className="workspace-template-line" /><span className="workspace-template-line workspace-template-line--short" /><span className="workspace-template-line" /><span className="workspace-template-line workspace-template-line--medium" /><span className="workspace-template-rule workspace-template-rule--lower" /></div>}
                  {page.elements.map((item, index) => <div aria-label={`${item.kind} element`} className={`workspace-element workspace-element--${item.kind}${page.id === activePageId && selectedSet.has(item.id) ? " is-selected" : ""}`} key={item.id} onPointerDown={(event) => beginItemDrag(event, page, item)} style={{ left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`, zIndex: index + 1, ...(item.kind === "sticky" ? { backgroundColor: text(item, "color", COLORS[0]) } : {}) }}>
                    <Contents item={item} onEdit={(key, value) => editData(page.id, item, key, value)} onCheckpoint={checkpoint} onCheck={(index) => { checkpoint(); const checked = Array.isArray(item.data.checked) ? [...item.data.checked as boolean[]] : []; checked[index] = !checked[index]; editData(page.id, item, "checked", checked); }} />
                    {page.id === activePageId && selectedSet.has(item.id) && <><span className="workspace-selection-label">{item.kind}</span><button aria-label="Resize element" className="workspace-resize-handle" onPointerDown={(event) => resizeDown(event, page, item)} type="button" /></>}
                  </div>)}
                  {page.id === activePageId && contextualItem && <div
                    aria-label="Selected element controls"
                    className="workspace-selection-toolbar"
                    onPointerDown={(event) => event.stopPropagation()}
                    role="toolbar"
                    style={{
                      left: `${Math.min(70, Math.max(30, contextualItem.x + contextualItem.width / 2))}%`,
                      top: `${Math.max(1, contextualItem.y)}%`,
                      zIndex: page.elements.length + 2,
                      transform: contextualItem.y >= 18 ? "translate(-50%, calc(-100% - 0.6rem))" : "translate(-50%, 0.55rem)",
                    }}
                  >
                    {(contextualItem.kind === "text" || contextualItem.kind === "sticky") && <div className="workspace-selection-colors" aria-label="Element color">
                      {(contextualItem.kind === "sticky" ? COLORS : TEXT_COLORS).map((color) => <button
                        key={color}
                        aria-label={`Set color to ${color}`}
                        aria-pressed={text(contextualItem, "color", contextualItem.kind === "sticky" ? COLORS[0] : "#292a38") === color}
                        className={`workspace-selection-swatch${text(contextualItem, "color", contextualItem.kind === "sticky" ? COLORS[0] : "#292a38") === color ? " is-active" : ""}`}
                        onClick={() => updateElementData(page.id, contextualItem, "color", color)}
                        style={{ backgroundColor: color }}
                        type="button"
                      />)}
                    </div>}
                    {contextualItem.kind === "text" && <div className="workspace-selection-sizes" aria-label="Text size">
                      {(["small", "medium", "large"] as const).map((size) => <button
                        key={size}
                        aria-label={`${size[0].toUpperCase()} text size`}
                        aria-pressed={text(contextualItem, "size", "medium") === size}
                        className={`workspace-selection-size${text(contextualItem, "size", "medium") === size ? " is-active" : ""}`}
                        onClick={() => updateElementData(page.id, contextualItem, "size", size)}
                        type="button"
                      >{size[0].toUpperCase()}</button>)}
                    </div>}
                    <span className="workspace-selection-divider" />
                    <Tip label="Bring forward"><button aria-label="Bring forward" className="workspace-selection-action" onClick={() => moveLayer(page.id, contextualItem.id, "forward")} type="button"><ArrowUp size={16} /></button></Tip>
                    <Tip label="Send backward"><button aria-label="Send backward" className="workspace-selection-action" onClick={() => moveLayer(page.id, contextualItem.id, "backward")} type="button"><ArrowDown size={16} /></button></Tip>
                    <span className="workspace-selection-divider" />
                    <Tip label="Duplicate element"><button aria-label="Duplicate element" className="workspace-selection-action" onClick={() => duplicateElement(page.id, contextualItem)} type="button"><Copy size={16} /></button></Tip>
                    <Tip label="Delete element"><button aria-label="Delete element" className="workspace-selection-action workspace-selection-delete" onClick={deleteSelected} type="button"><Trash2 size={16} /></button></Tip>
                  </div>}
                  {preview?.pageId === page.id && <div className={`workspace-pointer-preview workspace-pointer-preview--${preview.kind}${preview.kind === "shape" ? ` workspace-pointer-preview--${shape}` : ""}`} style={{ left: `${preview.x}%`, top: `${preview.y}%`, width: `${preview.width}%`, height: `${preview.height}%` }} />}
                  <span className="workspace-paper-number">{String(pageIndex + 1).padStart(2, "0")}</span>
                </div>
              </div>)}
            </div></div>
          </section>
        </div>
        <div className="workspace-drawing-toolbar" aria-label="Editing controls">
          <span className="workspace-drawing-label">EDIT</span>
          <Tip label="Undo (⌘Z / Ctrl+Z)"><button aria-label="Undo" className="workspace-drawing-tool" disabled={!canUndo} onClick={undo} type="button"><HugeiconsIcon icon={Undo02Icon} size={18} /></button></Tip>
          <Tip label="Redo (⇧⌘Z / Ctrl+Shift+Z)"><button aria-label="Redo" className="workspace-drawing-tool" disabled={!canRedo} onClick={redo} type="button"><HugeiconsIcon icon={Redo02Icon} size={18} /></button></Tip>
          {tool === "sticky" && <>{COLORS.map((color) => <button key={color} aria-label={`Sticky note color ${color}`} aria-pressed={stickyColor === color} className={`workspace-color-swatch${stickyColor === color ? " is-active" : ""}`} onClick={() => setStickyColor(color)} style={{ backgroundColor: color }} type="button" />)}</>}
          {tool === "shape" && <>{["rectangle", "ellipse", "line", "arrow"].map((entry) => <button key={entry} aria-label={`${entry} shape`} aria-pressed={shape === entry} className={`workspace-shape-choice${shape === entry ? " is-selected" : ""}`} onClick={() => setShape(entry)} type="button">{entry === "ellipse" ? "○" : entry === "line" ? "／" : entry === "arrow" ? "↗" : "□"}</button>)}</>}
          <span className="workspace-drawing-divider" />
          <Tip label="Delete selected elements"><button aria-label="Delete selected elements" className="workspace-drawing-tool" disabled={!selected.length} onClick={deleteSelected} type="button"><HugeiconsIcon icon={Delete02Icon} size={18} /></button></Tip>
          {!!selected.length && <Tip label="Copy selected elements"><button aria-label="Copy selected elements" className="workspace-drawing-tool" onClick={() => { copied.current = structuredClone(activePage.elements.filter((item) => selected.includes(item.id))); }} type="button"><HugeiconsIcon icon={Copy01Icon} size={18} /></button></Tip>}
        </div>
        {notice && <div className="workspace-notice" role="status">{notice}<Tip label="Dismiss message"><button aria-label="Dismiss message" onClick={() => setNotice(null)} type="button"><HugeiconsIcon icon={Cancel01Icon} size={16} /></button></Tip></div>}
      </main>
    </TooltipProvider>
  );
}
