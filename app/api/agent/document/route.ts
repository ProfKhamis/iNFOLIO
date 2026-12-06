import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import mammoth from "mammoth";
import { NextResponse } from "next/server";
import { CloudHikeError, getCurrentUser, UserProfileError } from "@/lib/auth";
import { authErrorResponse, isSameOriginRequest, readRequestBody } from "@/lib/auth-request";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 32 * 1024;
const MAX_EXTRACTED_CHARACTERS = 40_000;
const MAX_PDF_PAGES = 120;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md"]);

function extension(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index < 0 ? "" : filename.slice(index).toLowerCase();
}

function isPdf(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";
}

async function extractPdf(bytes: Uint8Array): Promise<{ text: string; truncated: boolean }> {
  const task = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const document = await task.promise;
    const output: string[] = [];
    let length = 0;
    const pagesToRead = Math.min(document.numPages, MAX_PDF_PAGES);
    let truncated = document.numPages > pagesToRead;

    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .filter(Boolean)
        .join(" ");
      const remaining = MAX_EXTRACTED_CHARACTERS - length;
      if (pageText.length > remaining) {
        output.push(pageText.slice(0, remaining));
        truncated = true;
        break;
      }
      output.push(pageText);
      length += pageText.length;
      if (length >= MAX_EXTRACTED_CHARACTERS) {
        truncated = pageNumber < document.numPages;
        break;
      }
    }

    return { text: output.join("\n\n"), truncated };
  } finally {
    await task.destroy();
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to upload a document." }, { status: 401 });
    }

    const body = await readRequestBody(request, MAX_REQUEST_BYTES);
    if (!body) {
      return NextResponse.json({ error: "Documents must be 5 MB or smaller." }, { status: 413 });
    }
    let form: FormData;
    try {
      form = await new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body,
      }).formData();
    } catch {
      return NextResponse.json({ error: "The uploaded document could not be read." }, { status: 400 });
    }

    const file = form.get("file");
    if (!(file instanceof File) || !file.size) {
      return NextResponse.json({ error: "Choose a document to upload." }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Documents must be 5 MB or smaller." }, { status: 413 });
    }
    const fileExtension = extension(file.name);
    if (!ALLOWED_EXTENSIONS.has(fileExtension)) {
      return NextResponse.json({ error: "Upload a PDF, DOCX, TXT, or Markdown document." }, { status: 415 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let extracted: { text: string; truncated: boolean };
    if (fileExtension === ".pdf") {
      if (!isPdf(bytes)) {
        return NextResponse.json({ error: "The selected file is not a valid PDF." }, { status: 400 });
      }
      extracted = await extractPdf(bytes);
    } else if (fileExtension === ".docx") {
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        return NextResponse.json({ error: "The selected file is not a valid DOCX document." }, { status: 400 });
      }
      const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      extracted = {
        text: result.value.slice(0, MAX_EXTRACTED_CHARACTERS),
        truncated: result.value.length > MAX_EXTRACTED_CHARACTERS,
      };
    } else {
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      extracted = {
        text: decoded.slice(0, MAX_EXTRACTED_CHARACTERS),
        truncated: decoded.length > MAX_EXTRACTED_CHARACTERS,
      };
    }

    if (!extracted.text.trim()) {
      return NextResponse.json(
        { error: "No readable text was found. Scanned PDFs need OCR before they can be used." },
        { status: 422 },
      );
    }
    return NextResponse.json({
      name: file.name.slice(0, 180),
      text: extracted.text,
      truncated: extracted.truncated,
    });
  } catch (error) {
    if (error instanceof CloudHikeError || error instanceof UserProfileError) {
      return authErrorResponse(error);
    }
    console.error("The agent could not extract document text.");
    return NextResponse.json({ error: "The document could not be read." }, { status: 422 });
  }
}
