"use client";

import * as React from "react";
import {
  Add01Icon,
  AiMagicIcon,
  Cancel01Icon,
  FileAddIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUp, Check, Expand, FileText, Globe2, Hand, Paperclip, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  AddElementToolSchema,
  AIContentDataSchema,
  AIListDataSchema,
  AITableDataSchema,
  CreatePageToolSchema,
  UpdateElementToolSchema,
  type NotebookElement,
  type NotebookPage,
} from "@/lib/notebooks/elements";
import {
  createAIElement,
  findAIElementPosition,
  markdownToElements,
} from "@/lib/notebooks/element-factory";

type AgentMode = "chat" | "write";
type AgentToolCall = {
  id: string;
  type: "function";
  function: {
    name: "agent_plan" | "add_element" | "update_element" | "create_page" |
      "browser_navigate" | "browser_click" | "browser_fill" |
      "browser_select" | "browser_press" | "browser_scroll" | "browser_snapshot";
    arguments: string;
  };
};
type ApiMessage = {
  role: "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: AgentToolCall[];
};
type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
export type AgentPreview = {
  pages: NotebookPage[];
  addedIds: string[];
  updatedIds: string[];
  createdPageIds: string[];
};
type AgentDocument = { name: string; text: string; truncated: boolean };
type BrowserPreview = {
  sessionId: string;
  liveViewUrl: string;
  title: string;
  url: string;
  snapshot: string;
  needsUserControl: boolean;
};
type Props = {
  notebookName: string;
  pages: NotebookPage[];
  activePageId: string;
  onPreviewChange: (preview: AgentPreview | null) => void;
  onKeepPreview: (preview: AgentPreview) => boolean;
  onClose: () => void;
};

const MAX_CHAT_HISTORY = 8;
const MAX_TOOL_CALLS = 3;
const MAX_AGENT_TURNS = 12;

function getElementContent(element: NotebookElement): string {
  if (typeof element.data.content === "string") return element.data.content;
  if (Array.isArray(element.data.items)) return element.data.items.filter((item): item is string => typeof item === "string").join("; ");
  if (Array.isArray(element.data.rows)) {
    return element.data.rows
      .filter(Array.isArray)
      .map((row) => row.filter((item): item is string => typeof item === "string").join(" | "))
      .join("\n");
  }
  if (typeof element.data.name === "string") return element.data.name;
  return "";
}

function summarizePage(page: NotebookPage | undefined): string {
  if (!page) return "This page is empty.";
  if (!page.elements.length) return "This page is empty.";
  return page.elements.slice(0, 20).map((element, index) => {
    const content = getElementContent(element).replace(/\s+/g, " ").trim();
    return `${index + 1}. ${element.kind} [id: ${element.id}]${content ? `: ${content.slice(0, 280)}` : ""}`;
  }).join("\n").slice(0, 8_000);
}

function suggestionsFor(page: NotebookPage | undefined): string[] {
  const kinds = new Set(page?.elements.map((element) => element.kind) ?? []);
  const suggestions = ["Summarize this page", "Make study notes"];
  if (kinds.has("code")) suggestions.push("Explain the code");
  else if (kinds.has("table") || kinds.has("list")) suggestions.push("Find key patterns");
  else suggestions.push("Draw a diagram");
  if (suggestions.length < 4) suggestions.push("Quiz me on this");
  return suggestions.slice(0, 4);
}

function hasExpectedData(kind: string, data: Record<string, unknown>): boolean {
  if (["text", "sticky", "code", "equation"].includes(kind)) return typeof data.content === "string";
  if (["list", "ordered-list", "checklist"].includes(kind)) return Array.isArray(data.items);
  return kind === "table" && Array.isArray(data.rows);
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function toolDataForElement(kind: string, data: Record<string, unknown>): boolean {
  if (!hasExpectedData(kind, data)) return false;
  if (["text", "sticky", "code", "equation"].includes(kind)) {
    return AIContentDataSchema.safeParse(data).success;
  }
  if (["list", "ordered-list", "checklist"].includes(kind)) {
    return AIListDataSchema.safeParse(data).success;
  }
  return kind === "table" && AITableDataSchema.safeParse(data).success;
}

export function AIAgentSidebar({
  notebookName,
  pages,
  activePageId,
  onPreviewChange,
  onKeepPreview,
  onClose,
}: Props) {
  const [mode, setMode] = React.useState<AgentMode>("chat");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [history, setHistory] = React.useState<ApiMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [document, setDocument] = React.useState<AgentDocument | null>(null);
  const [preview, setPreview] = React.useState<AgentPreview | null>(null);
  const [browserPreview, setBrowserPreview] = React.useState<BrowserPreview | null>(null);
  const [takingControl, setTakingControl] = React.useState(false);
  const [browserExpanded, setBrowserExpanded] = React.useState(false);
  const [browserActivityVersion, setBrowserActivityVersion] = React.useState(0);
  const [selection, setSelection] = React.useState<{ text: string; left: number; top: number } | null>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const documentInputRef = React.useRef<HTMLInputElement>(null);
  const previewRef = React.useRef<AgentPreview | null>(null);
  const activePage = (preview?.pages ?? pages).find((page) => page.id === activePageId);
  const suggestions = suggestionsFor(activePage);
  const pageSummary = summarizePage(activePage);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, browserPreview]);

  function setStagedPreview(next: AgentPreview | null) {
    previewRef.current = next;
    setPreview(next);
    onPreviewChange(next);
  }

  function getContext(): string {
    const currentPages = previewRef.current?.pages ?? pages;
    const currentPage = currentPages.find((page) => page.id === activePageId);
    return [
      `Notebook: ${notebookName}`,
      `Current page id: ${activePageId}`,
      `Current page summary:\n${summarizePage(currentPage)}`,
      document
        ? `Attached document "${document.name}"${document.truncated ? " (text extraction was truncated)" : ""}:\n${document.text}`
        : "",
      browserPreview
        ? `Cloud browser session is open at "${browserPreview.title}" (${browserPreview.url}). Use browser_snapshot to inspect the live page before continuing.`
        : "",
    ].filter(Boolean).join("\n\n").slice(0, 50_000);
  }

  async function streamMessage(
    apiMessages: ApiMessage[],
    turn: number,
    assistantId: string,
  ): Promise<{ content: string; toolCalls: AgentToolCall[] }> {
    const response = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: apiMessages,
        context: getContext(),
        mode,
        turn,
        maxTurns: MAX_AGENT_TURNS,
      }),
    });
    if (!response.ok || !response.body) {
      const result = await readJson(response);
      throw new Error(typeof result.error === "string" ? result.error : `The AI request failed (${response.status}).`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let content = "";
    let toolCalls: AgentToolCall[] = [];
    function processLine(line: string) {
      if (!line.startsWith("data:")) return;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (event.type === "delta" && typeof event.content === "string") {
        content += event.content;
        setMessages((items) => items.map((item) =>
          item.id === assistantId ? { ...item, content: item.content + event.content } : item,
        ));
      } else if (event.type === "tool_calls" && Array.isArray(event.toolCalls)) {
        toolCalls = event.toolCalls as AgentToolCall[];
      } else if (event.type === "error" && typeof event.error === "string") {
        throw new Error(event.error);
      }
    }
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";
        for (const line of lines) processLine(line);
      }
      buffered += decoder.decode();
      if (buffered) processLine(buffered);
      return { content, toolCalls };
    } finally {
      reader.releaseLock();
    }
  }

  function applyToolCall(
    call: AgentToolCall,
    current: AgentPreview,
  ): { preview: AgentPreview; result: string } {
    let args: unknown;
    try {
      args = JSON.parse(call.function.arguments);
    } catch {
      return { preview: current, result: "Invalid JSON arguments." };
    }
    const next: AgentPreview = {
      pages: structuredClone(current.pages),
      addedIds: [...current.addedIds],
      updatedIds: [...current.updatedIds],
      createdPageIds: [...current.createdPageIds],
    };

    if (call.function.name === "add_element") {
      const parsed = AddElementToolSchema.safeParse(args);
      if (!parsed.success) return { preview: current, result: "The requested element did not match the notebook schema." };
      const target = next.pages.find((page) => page.id === parsed.data.pageId);
      if (!target) return { preview: current, result: "That notebook page does not exist." };
      const position = findAIElementPosition(parsed.data.kind, parsed.data.data, target.elements);
      if (!position) return { preview: current, result: "There is no free space for another element on that page." };
      const element = createAIElement(parsed.data.kind, parsed.data.data, target.elements, target.id);
      if (!element) return { preview: current, result: "The element could not be created from the supplied data." };
      target.elements.push({ ...element, ...position });
      next.addedIds.push(element.id);
      return { preview: next, result: `Staged ${parsed.data.kind} ${element.id} at a free position on page ${target.id}.` };
    }

    if (call.function.name === "update_element") {
      const parsed = UpdateElementToolSchema.safeParse(args);
      if (!parsed.success) return { preview: current, result: "The update did not match the notebook schema." };
      const page = next.pages.find((candidate) => candidate.id === parsed.data.pageId);
      const element = page?.elements.find((candidate) => candidate.id === parsed.data.elementId);
      if (!page || !element) return { preview: current, result: "The target element was not found." };
      if (!toolDataForElement(element.kind, parsed.data.data)) {
        return { preview: current, result: "Replacement data does not match the target element type." };
      }
      element.data = parsed.data.data;
      next.updatedIds.push(element.id);
      return { preview: next, result: `Staged an update to ${element.id}.` };
    }

    if (call.function.name === "create_page") {
      const parsed = CreatePageToolSchema.safeParse(args);
      if (!parsed.success) return { preview: current, result: "The page request was invalid." };
      const template = parsed.data.template ?? pages.find((page) => page.id === activePageId)?.template ?? "blank";
      const id = crypto.randomUUID();
      next.pages.push({ id, template, elements: [] });
      next.createdPageIds.push(id);
      return { preview: next, result: `Staged page ${id}. Use this id to add content to the new page.` };
    }
    return { preview: current, result: "Unsupported notebook action." };
  }

  async function submitMessage(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setSelection(null);
    setInput("");
    setBusy(true);
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    const userMessage: ApiMessage = { role: "user", content };
    const nextMessages: ChatMessage[] = [
      ...messages,
      { id: userId, role: "user", content },
      { id: assistantId, role: "assistant", content: "" },
    ];
    setMessages(nextMessages);
    const runMessages = [...history, userMessage].slice(-MAX_CHAT_HISTORY);
    let finalContent = "";
    let needsUserControl = false;
    let browserWasUsed = Boolean(browserPreview);
    try {
      for (let turn = 0; turn < MAX_AGENT_TURNS; turn += 1) {
        const response = await streamMessage(runMessages, turn, assistantId);
        finalContent = response.content;
        if (!response.toolCalls.length) break;

        const acceptedCalls = response.toolCalls.slice(0, MAX_TOOL_CALLS);
        const previousToolBatch = runMessages.findIndex((message) =>
          message.role === "assistant" &&
          message.tool_calls?.length &&
          !message.tool_calls.some((call) => call.function.name === "agent_plan"),
        );
        if (previousToolBatch >= 0) runMessages.splice(previousToolBatch);
        runMessages.push({
          role: "assistant",
          content: response.content,
          tool_calls: acceptedCalls,
        });
        let nextPreview = previewRef.current ?? {
          pages: structuredClone(pages),
          addedIds: [],
          updatedIds: [],
          createdPageIds: [],
        };
        for (const call of acceptedCalls) {
          if (call.function.name === "agent_plan") {
            let plan: unknown;
            try {
              const args: unknown = JSON.parse(call.function.arguments);
              plan = typeof args === "object" && args !== null && "plan" in args ? args.plan : null;
            } catch {
              plan = null;
            }
            if (typeof plan !== "string" || !plan.trim()) {
              runMessages.push({ role: "tool", tool_call_id: call.id, content: "The plan was empty. Create a brief practical plan before acting." });
              continue;
            }
            const userFacingPlan = plan.trim().slice(0, 600);
            setMessages((items) => items.map((item) => item.id === assistantId
              ? { ...item, content: `${item.content.trimEnd()}${item.content.trim() ? "\n\n" : ""}Plan: ${userFacingPlan}` }
              : item));
            runMessages.push({ role: "tool", tool_call_id: call.id, content: "The concise plan was shown to the user. Proceed with the plan." });
            continue;
          }
          if (call.function.name.startsWith("browser_")) {
            browserWasUsed = true;
            const result = await runBrowserTool(call);
            runMessages.push({ role: "tool", tool_call_id: call.id, content: result.result });
            if (result.needsUserControl) {
              needsUserControl = true;
              break;
            }
            continue;
          }
          const result = applyToolCall(call, nextPreview);
          nextPreview = result.preview;
          if (result.preview !== previewRef.current) setStagedPreview(result.preview);
          runMessages.push({ role: "tool", tool_call_id: call.id, content: result.result });
        }
        if (response.toolCalls.length > acceptedCalls.length) {
          setError("Some agent actions were skipped to keep this run within its tool limit.");
        }
        if (needsUserControl || turn === MAX_AGENT_TURNS - 1) break;
      }

      if (needsUserControl) {
        setMessages((items) => items.map((item) => item.id === assistantId
          ? {
              ...item,
              content: `${item.content.trimEnd()}\n\nThis site needs you to complete sign-in or verification. Choose Take Control below, then send "continue" when you’re done.`,
            }
          : item));
      }

      const assistantMessage: ApiMessage = { role: "assistant", content: finalContent };
      setHistory(
        [...runMessages, assistantMessage]
          .filter((message) => message.role !== "tool" && !message.tool_calls)
          .slice(-MAX_CHAT_HISTORY),
      );
      if (browserWasUsed && !needsUserControl) {
        try {
          await closeCloudBrowser();
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : "The browser session could not be closed.");
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The AI request failed. Please try again.");
      setMessages((items) => items.filter((item) => item.id !== assistantId || item.content.trim()));
    } finally {
      setBusy(false);
    }
  }

  function addMarkdownToNotebook(markdown: string) {
    const current = previewRef.current ?? {
      pages: structuredClone(pages),
      addedIds: [],
      updatedIds: [],
      createdPageIds: [],
    };
    const target = current.pages.find((page) => page.id === activePageId);
    if (!target) {
      setError("The current notebook page is no longer available.");
      return;
    }
    const elements = markdownToElements(markdown, target.elements, target.id);
    if (!elements.length) {
      setError("There is no free space on the page for this reply.");
      return;
    }
    const next: AgentPreview = {
      ...current,
      pages: current.pages.map((page) => page.id === target.id
        ? { ...page, elements: [...page.elements, ...elements] }
        : page),
      addedIds: [...current.addedIds, ...elements.map((element) => element.id)],
    };
    setStagedPreview(next);
  }

  function onReplyMouseUp(event: React.MouseEvent<HTMLDivElement>) {
    const selectedText = window.getSelection()?.toString().trim();
    const selectionObject = window.getSelection();
    if (!selectedText || !selectionObject?.rangeCount || !panelRef.current) {
      setSelection(null);
      return;
    }
    const range = selectionObject.getRangeAt(0);
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setSelection(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    const panelRect = panelRef.current.getBoundingClientRect();
    setSelection({
      text: selectedText.slice(0, 4_000),
      left: Math.max(12, Math.min(rect.left - panelRect.left, panelRect.width - 230)),
      top: Math.max(42, rect.bottom - panelRect.top + 8),
    });
  }

  function addSelection(asSticky: boolean) {
    if (!selection) return;
    const selectedText = selection.text;
    if (!asSticky) {
      addMarkdownToNotebook(selectedText);
      setSelection(null);
      return;
    }
    const current = previewRef.current ?? {
      pages: structuredClone(pages),
      addedIds: [],
      updatedIds: [],
      createdPageIds: [],
    };
    const target = current.pages.find((page) => page.id === activePageId);
    const element = target
      ? createAIElement("sticky", { content: selectedText }, target.elements, target.id)
      : null;
    if (!target || !element) {
      setError("There is no free space for a sticky note on this page.");
      setSelection(null);
      return;
    }
    setStagedPreview({
      ...current,
      pages: current.pages.map((page) => page.id === target.id
        ? { ...page, elements: [...page.elements, element] }
        : page),
      addedIds: [...current.addedIds, element.id],
    });
    setSelection(null);
  }

  async function uploadDocument(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError("Documents must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/agent/document", { method: "POST", body });
      const result = await readJson(response);
      if (!response.ok || typeof result.text !== "string" || typeof result.name !== "string") {
        throw new Error(typeof result.error === "string" ? result.error : "The document could not be read.");
      }
      setDocument({
        name: result.name,
        text: result.text,
        truncated: result.truncated === true,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The document could not be read.");
    } finally {
      setUploading(false);
      if (documentInputRef.current) documentInputRef.current.value = "";
    }
  }

  async function runBrowserTool(call: AgentToolCall): Promise<{ result: string; needsUserControl: boolean }> {
    let args: unknown;
    try {
      args = JSON.parse(call.function.arguments);
    } catch {
      return { result: "The browser action arguments were invalid JSON.", needsUserControl: false };
    }
    if (typeof args !== "object" || args === null || Array.isArray(args)) {
      return { result: "The browser action arguments were invalid.", needsUserControl: false };
    }

    const response = await fetch("/api/agent/browser", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...args, name: call.function.name }),
    });
    if (!response.ok || !response.body) {
      const result = await readJson(response);
      return {
        result: typeof result.error === "string" ? result.error : `The browser action failed (${response.status}).`,
        needsUserControl: false,
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let title = "";
    let url = "";
    let snapshot = "";
    let needsUserControl = false;
    let failure = "";
    let receivedState = false;
    function processLine(line: string) {
      if (!line.startsWith("data:")) return;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (event.type === "session" &&
        typeof event.sessionId === "string" &&
        typeof event.liveViewUrl === "string") {
        setBrowserPreview((current) => ({
          sessionId: event.sessionId as string,
          liveViewUrl: current && current.sessionId === event.sessionId
            ? current.liveViewUrl
            : event.liveViewUrl as string,
          title: current?.title ?? "Starting browser…",
          url: current?.url ?? "",
          snapshot: current?.snapshot ?? "",
          needsUserControl: false,
        }));
        setBrowserActivityVersion((version) => version + 1);
      } else if (event.type === "state") {
        title = typeof event.title === "string" ? event.title : "";
        url = typeof event.url === "string" ? event.url : "";
        snapshot = typeof event.snapshot === "string" ? event.snapshot : "";
        needsUserControl = event.needsUserControl === true;
        receivedState = true;
        setBrowserPreview((current) => current ? {
          ...current,
          title,
          url,
          snapshot,
          needsUserControl,
        } : current);
        setBrowserActivityVersion((version) => version + 1);
      } else if (event.type === "error" && typeof event.error === "string") {
        failure = event.error;
      }
    }
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split(/\r?\n/);
        buffered = lines.pop() ?? "";
        for (const line of lines) processLine(line);
      }
      buffered += decoder.decode();
      if (buffered) processLine(buffered);
    } finally {
      reader.releaseLock();
    }

    if (failure) return { result: `Browser action failed: ${failure}`, needsUserControl: false };
    if (!receivedState) {
      return { result: "The browser did not return page details. Try the action again.", needsUserControl: false };
    }
    if (needsUserControl) {
      return {
        result: "This page requires a human to complete sign-in or verification. Stop browser actions and ask the user to take control.",
        needsUserControl: true,
      };
    }
    return {
      result: `Page: ${title || "(untitled)"}\nURL: ${url}\nVisible page text:\n${snapshot || "(No visible text.)"}`,
      needsUserControl: false,
    };
  }

  async function touchBrowser() {
    try {
      const response = await fetch("/api/agent/browser", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "browser_touch" }),
      });
      if (!response.ok) {
        const result = await readJson(response);
        setError(typeof result.error === "string" ? result.error : "The browser session could not be kept active.");
      }
    } catch {
      setError("The browser session could not be kept active.");
    }
  }

  const closeCloudBrowser = React.useCallback(async () => {
    const response = await fetch("/api/agent/browser", { method: "DELETE" });
    if (!response.ok) {
      const result = await readJson(response);
      throw new Error(typeof result.error === "string" ? result.error : "The browser session could not be closed.");
    }
    setBrowserPreview(null);
    setTakingControl(false);
    setBrowserExpanded(false);
  }, []);

  function noteBrowserControlActivity() {
    setBrowserActivityVersion((version) => version + 1);
    void touchBrowser();
  }

  React.useEffect(() => {
    if (!browserPreview) return;
    const timer = window.setTimeout(() => {
      void closeCloudBrowser().catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : "The idle browser session could not be closed.");
      });
    }, 2 * 60 * 1000);
    return () => window.clearTimeout(timer);
  }, [browserPreview, browserActivityVersion, closeCloudBrowser]);

  async function closeSidebar() {
    if (browserPreview) {
      try {
        await closeCloudBrowser();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The browser session could not be closed.");
        return;
      }
    }
    onClose();
  }

  function keepPreview() {
    if (!preview) return;
    if (!onKeepPreview(preview)) {
      setError("Some changes no longer fit in free space. Discard or edit the preview before keeping it.");
      return;
    }
    setStagedPreview(null);
  }

  const selectionStyle = selection
    ? ({ left: selection.left, top: selection.top } as React.CSSProperties)
    : undefined;

  return (
    <aside className="ai-agent-panel" aria-label="AI Agent">
      <div className="ai-agent-panel-inner" ref={panelRef}>
        <header className="ai-agent-header">
          <div className="ai-agent-title">
            <span className="ai-agent-mark"><HugeiconsIcon icon={AiMagicIcon} size={17} /></span>
            <div><strong>AI Agent</strong><span>Notebook assistant</span></div>
          </div>
          <Button aria-label="Close AI Agent" className="ai-agent-close" disabled={busy} onClick={() => void closeSidebar()} size="icon-sm" variant="ghost">
            <HugeiconsIcon icon={Cancel01Icon} size={18} />
          </Button>
        </header>

        <div className="ai-agent-context">
          <span className="ai-agent-context-label">CURRENT PAGE</span>
          <p>{pageSummary.slice(0, 380)}</p>
        </div>

        <div className="ai-agent-mode" role="group" aria-label="Agent response mode">
          <button aria-pressed={mode === "chat"} onClick={() => setMode("chat")} type="button">Reply in chat</button>
          <button aria-pressed={mode === "write"} onClick={() => setMode("write")} type="button">Write to notebook</button>
        </div>
        <div className="ai-agent-messages" ref={scrollRef} aria-live="polite">
          {!messages.length && (
            <div className="ai-agent-welcome">
              <span className="ai-agent-welcome-icon"><Sparkles size={18} /></span>
              <h2>What would you like to work on?</h2>
              <p>Ask about this page or attach a document to explore it together.</p>
              <div className="ai-agent-suggestions">
                {suggestions.map((suggestion) => (
                  <button key={suggestion} onClick={() => void submitMessage(suggestion)} type="button">
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message) => (
            <article className={`ai-agent-message ai-agent-message--${message.role}`} key={message.id}>
              <div className="ai-agent-message-label">{message.role === "assistant" ? "AI Agent" : "You"}</div>
              <div className="ai-agent-message-content" onMouseUp={message.role === "assistant" ? onReplyMouseUp : undefined}>
                {message.content || (busy && message.role === "assistant" ? <span className="ai-agent-thinking">Thinking…</span> : null)}
              </div>
              {message.role === "assistant" && message.content.trim() && (
                <Button
                  className="ai-agent-add-reply"
                  disabled={busy}
                  onClick={() => addMarkdownToNotebook(message.content)}
                  size="sm"
                  variant="outline"
                >
                  <HugeiconsIcon icon={Add01Icon} size={15} /> Add to notebook
                </Button>
              )}
            </article>
          ))}
          {browserPreview && (
            <section className="ai-agent-browser-card" aria-label="Cloud browser preview">
              <div className="ai-agent-browser-heading">
                <span><Globe2 size={15} /> Cloud browser</span>
                <span className="ai-agent-browser-live"><i /> Live</span>
              </div>
              <div
                className="ai-agent-browser-frame"
                onPointerDownCapture={takingControl ? noteBrowserControlActivity : undefined}
              >
                {browserExpanded ? (
                  <div className="ai-agent-browser-placeholder">
                    <Expand size={18} />
                    <span>Browser opened in full view</span>
                  </div>
                ) : (
                  <iframe
                    allow="clipboard-read; clipboard-write"
                    className={takingControl ? "is-interactive" : ""}
                    referrerPolicy="no-referrer"
                    sandbox="allow-same-origin allow-scripts"
                    src={browserPreview.liveViewUrl}
                    title={browserPreview.title || "Live cloud browser"}
                  />
                )}
              </div>
              <div className="ai-agent-browser-info">
                <strong>{browserPreview.title || "Opening webpage…"}</strong>
                <span>{browserPreview.url || "Connecting to Browserbase"}</span>
              </div>
              {browserPreview.needsUserControl && (
                <p className="ai-agent-browser-handoff" role="status">
                  Sign-in or verification is needed. Take control to continue securely.
                </p>
              )}
              <div className="ai-agent-browser-actions">
                <Button
                  disabled={busy}
                  onClick={() => {
                    setTakingControl((active) => !active);
                    noteBrowserControlActivity();
                  }}
                  size="sm"
                  variant={takingControl ? "secondary" : "outline"}
                >
                  {takingControl ? <X size={14} /> : <Hand size={14} />}
                  {takingControl ? "Release control" : "Take Control"}
                </Button>
                <Button onClick={() => setBrowserExpanded(true)} size="sm" variant="outline">
                  <Expand size={14} /> Expand
                </Button>
              </div>
              <Dialog open={browserExpanded} onOpenChange={setBrowserExpanded}>
                <DialogContent className="ai-agent-browser-dialog" showCloseButton>
                  <header className="ai-agent-browser-dialog-header">
                    <div className="ai-agent-browser-dialog-icon"><Globe2 size={17} /></div>
                    <div>
                      <DialogTitle>Cloud browser</DialogTitle>
                      <DialogDescription>{browserPreview.title || browserPreview.url || "Live Browserbase session"}</DialogDescription>
                    </div>
                  </header>
                  <div
                    className="ai-agent-browser-dialog-frame"
                    onPointerDownCapture={takingControl ? noteBrowserControlActivity : undefined}
                  >
                    <iframe
                      allow="clipboard-read; clipboard-write"
                      className={takingControl ? "is-interactive" : ""}
                      referrerPolicy="no-referrer"
                      sandbox="allow-same-origin allow-scripts"
                      src={browserPreview.liveViewUrl}
                      title={browserPreview.title || "Expanded live cloud browser"}
                    />
                  </div>
                  <div className="ai-agent-browser-dialog-actions">
                    <Button
                      disabled={busy}
                      onClick={() => {
                        setTakingControl((active) => !active);
                        noteBrowserControlActivity();
                      }}
                      size="sm"
                      variant={takingControl ? "secondary" : "outline"}
                    >
                      {takingControl ? <X size={14} /> : <Hand size={14} />}
                      {takingControl ? "Release control" : "Take Control"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </section>
          )}
        </div>
        {selection && (
          <div className="ai-agent-selection-popover" style={selectionStyle} role="toolbar" aria-label="Selected reply actions">
            <button onClick={() => addSelection(false)} type="button"><HugeiconsIcon icon={Add01Icon} size={14} />Add selection</button>
            <button onClick={() => addSelection(true)} type="button"><HugeiconsIcon icon={FileAddIcon} size={14} />Add as sticky</button>
            <button onClick={() => { setInput(`Explain this selection: "${selection.text}"`); setSelection(null); inputRef.current?.focus(); }} type="button">Ask follow-up</button>
          </div>
        )}

        {preview && (
          <div className="ai-agent-preview-bar">
            <span>{preview.addedIds.length + preview.createdPageIds.length} new · {preview.updatedIds.length} updated</span>
            <Button onClick={keepPreview} size="sm"><Check size={14} /> Keep</Button>
            <Button onClick={() => setStagedPreview(null)} size="sm" variant="outline"><X size={14} /> Discard</Button>
          </div>
        )}

        {document && (
          <div className="ai-agent-document">
            <FileText size={15} />
            <span title={document.name}>{document.name}{document.truncated ? " · excerpt" : ""}</span>
            <button aria-label="Remove attached document" onClick={() => setDocument(null)} type="button"><X size={14} /></button>
          </div>
        )}
        {error && <p className="ai-agent-error" role="alert">{error}</p>}

        <form className="ai-agent-composer" onSubmit={(event) => { event.preventDefault(); void submitMessage(input); }}>
          <input
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            className="ai-agent-file-input"
            onChange={(event) => void uploadDocument(event.target.files?.[0])}
            ref={documentInputRef}
            type="file"
          />
          <textarea
            aria-label="Message the AI Agent"
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submitMessage(input);
              }
            }}
            placeholder={mode === "write" ? "Describe what to add or change…" : "Ask anything about this page…"}
            ref={inputRef}
            rows={2}
            value={input}
          />
          <div className="ai-agent-composer-footer">
            <div className="ai-agent-composer-hint">
              <Button aria-label="Upload a PDF or document (max 5 MB)" disabled={uploading || busy} onClick={() => documentInputRef.current?.click()} size="icon-sm" type="button" variant="ghost">
                <Paperclip size={16} />
              </Button>
              <span>{uploading ? "Reading…" : "PDF, DOCX, TXT · max 5 MB"}</span>
            </div>
            <Button aria-label="Send message" disabled={busy || !input.trim()} size="icon-sm" type="submit">
              <ArrowUp size={17} />
            </Button>
          </div>
        </form>
        <p className="ai-agent-footer-note">AI responses can be inaccurate. Review changes before keeping.</p>
      </div>
    </aside>
  );
}
