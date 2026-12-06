import {
  AddElementToolSchema,
  type AIElementKind,
  type NotebookElement,
} from "@/lib/notebooks/elements";

type ElementData = Record<string, unknown>;
type ElementDraft = { kind: AIElementKind; data: ElementData };

function findFreePosition(
  existing: NotebookElement[],
  width: number,
  height: number,
): { x: number; y: number } | null {
  const gap = 1.5;
  for (let y = 4; y + height <= 99; y += 4) {
    for (let x = 4; x + width <= 99; x += 4) {
      const overlaps = existing.some((item) =>
        x < item.x + item.width + gap &&
        x + width + gap > item.x &&
        y < item.y + item.height + gap &&
        y + height + gap > item.y,
      );
      if (!overlaps) return { x, y };
    }
  }
  return null;
}

function dimensions(kind: AIElementKind, data: ElementData) {
  if (kind === "table") return { width: 56, height: 24 };
  if (kind === "code") return { width: 56, height: 24 };
  if (kind === "equation") return { width: 42, height: 14 };
  if (kind === "list" || kind === "ordered-list" || kind === "checklist") {
    const items = Array.isArray(data.items) ? data.items.length : 3;
    return { width: 42, height: Math.min(42, 12 + items * 4) };
  }
  const content = typeof data.content === "string" ? data.content : "";
  return { width: 46, height: Math.min(38, Math.max(12, 8 + Math.ceil(content.length / 90) * 3)) };
}

function makeElement(
  draft: ElementDraft,
  existing: NotebookElement[],
  pageId: string,
): NotebookElement | null {
  const size = dimensions(draft.kind, draft.data);
  const position = findFreePosition(existing, size.width, size.height);
  if (!position) return null;
  const validated = AddElementToolSchema.safeParse({
    pageId,
    kind: draft.kind,
    data: draft.data,
    ...position,
    ...size,
  });
  if (!validated.success) return null;
  return {
    id: crypto.randomUUID(),
    kind: draft.kind,
    ...position,
    ...size,
    data: draft.data,
  };
}

function parseMarkdown(markdown: string): ElementDraft[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ElementDraft[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }
    const code = line.match(/^```(\w+)?$/);
    if (code) {
      const content: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        content.push(lines[index++]);
      }
      index += 1;
      blocks.push({ kind: "code", data: { content: content.join("\n"), language: code[1] ?? "text" } });
      continue;
    }
    if (line.startsWith("$$")) {
      if (line.length > 4 && line.endsWith("$$")) {
        blocks.push({ kind: "equation", data: { content: line.slice(2, -2).trim() } });
        index += 1;
        continue;
      }
      const formula: string[] = [];
      const first = line.slice(2).replace(/\$\$$/, "").trim();
      if (first) formula.push(first);
      index += 1;
      while (index < lines.length && !lines[index].includes("$$")) formula.push(lines[index++]);
      if (index < lines.length) {
        const last = lines[index].replace(/\$\$/g, "").trim();
        if (last) formula.push(last);
        index += 1;
      }
      blocks.push({ kind: "equation", data: { content: formula.join("\n") } });
      continue;
    }
    if (line.startsWith("|") && index + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[index + 1].trim())) {
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        const cells = lines[index++].trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
        if (!cells.every((cell) => /^:?-{3,}:?$/.test(cell))) rows.push(cells.slice(0, 20));
      }
      if (rows.length) blocks.push({ kind: "table", data: { rows: rows.slice(0, 20) } });
      continue;
    }
    if (/^[-*+]\s/.test(line) || /^\d+[.)]\s/.test(line)) {
      const ordered = /^\d+[.)]\s/.test(line);
      const items: string[] = [];
      while (index < lines.length && (/^[-*+]\s/.test(lines[index].trim()) || /^\d+[.)]\s/.test(lines[index].trim()))) {
        items.push(lines[index++].trim().replace(/^([-*+]|\d+[.)])\s+/, ""));
      }
      blocks.push({ kind: ordered ? "ordered-list" : "list", data: { items } });
      continue;
    }
    const paragraph = [line.replace(/^#{1,6}\s+/, "")];
    index += 1;
    while (index < lines.length && lines[index].trim() && !/^(?:```|\$\$|\||[-*+]\s|\d+[.)]\s)/.test(lines[index].trim())) {
      paragraph.push(lines[index++].trim());
    }
    blocks.push({ kind: "text", data: { content: paragraph.join("\n") } });
  }
  return blocks;
}

export function markdownToElements(
  markdown: string,
  existing: NotebookElement[],
  pageId: string,
): NotebookElement[] {
  const result: NotebookElement[] = [];
  for (const draft of parseMarkdown(markdown).slice(0, 20)) {
    const element = makeElement(draft, [...existing, ...result], pageId);
    if (element) result.push(element);
  }
  return result;
}

export function createAIElement(
  kind: AIElementKind,
  data: ElementData,
  existing: NotebookElement[],
  pageId: string,
): NotebookElement | null {
  return makeElement({ kind, data }, existing, pageId);
}

export function findAIElementPosition(
  kind: AIElementKind,
  data: ElementData,
  existing: NotebookElement[],
): { x: number; y: number; width: number; height: number } | null {
  const size = dimensions(kind, data);
  const position = findFreePosition(existing, size.width, size.height);
  return position ? { ...position, ...size } : null;
}
