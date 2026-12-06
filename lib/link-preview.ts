import "server-only";

import { lookup } from "node:dns/promises";
import type { LookupAddress, LookupOptions } from "node:dns";
import * as http from "node:http";
import * as https from "node:https";
import { isIP } from "node:net";

const MAX_HTML_BYTES = 256 * 1024;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

export class LinkPreviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkPreviewError";
  }
}

export type LinkPreview = {
  title: string;
  description: string;
  siteName: string;
  image?: string;
};

type HtmlResponse = {
  status: number;
  contentType: string;
  location: string | undefined;
  html: string;
};

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [first, second, third] = address.split(".").map(Number);
    if (
      first === 0 || first === 10 || first === 127 || first >= 224 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && (
        second === 0 || second === 168 || (second === 88 && third === 99)
      )) ||
      (first === 198 && (
        second === 18 || second === 19 || (second === 51 && third === 100)
      )) ||
      (first === 203 && second === 0 && third === 113)
    ) return false;
    return true;
  }

  if (family === 6) {
    const [first, second, third] = address.toLowerCase().split(":").map((part) => parseInt(part || "0", 16));
    if (
      (first & 0xe000) !== 0x2000 ||
      (first === 0x2001 && (
        second === 0 || second === 0x0db8 || (second === 2 && third === 0)
      )) ||
      first === 0x2002
    ) return false;
    return true;
  }

  return false;
}

function parsePublicUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new LinkPreviewError("Enter a valid web link.");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    (url.port.length > 0 && url.port !== (url.protocol === "https:" ? "443" : "80")) ||
    isIP(hostname) !== 0 ||
    !hostname.includes(".") ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new LinkPreviewError("This link cannot be previewed.");
  }

  return url;
}

async function resolvePublicAddress(hostname: string): Promise<LookupAddress> {
  let addresses: LookupAddress[];
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new LinkPreviewError("The link host could not be reached.");
  }

  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new LinkPreviewError("This link cannot be previewed.");
  }

  return addresses[0];
}

function pinnedLookup(address: LookupAddress) {
  return (
    _hostname: string,
    options: LookupOptions,
    callback: (
      error: NodeJS.ErrnoException | null,
      address: string | LookupAddress[],
      family?: number,
    ) => void,
  ) => {
    if (options.all) callback(null, [address]);
    else callback(null, address.address, address.family);
  };
}

function requestHtml(url: URL, address: LookupAddress): Promise<HtmlResponse> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(url, {
      headers: {
        accept: "text/html,application/xhtml+xml",
        "accept-encoding": "identity",
        "user-agent": "iNFOLIO-Link-Preview/1.0",
      },
      lookup: pinnedLookup(address),
      method: "GET",
    }, (response) => {
      const status = response.statusCode ?? 0;
      const contentType = response.headers["content-type"] ?? "";
      const location = response.headers.location;
      const isRedirect = status >= 300 && status < 400;

      if (isRedirect || !/^text\/html\b|^application\/xhtml\+xml\b/i.test(contentType)) {
        response.resume();
        finish({ status, contentType, location, html: "" });
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      response.on("data", (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buffer.byteLength;
        if (totalBytes > MAX_HTML_BYTES) {
          fail(new LinkPreviewError("The linked page is too large to preview."));
          request.destroy();
          return;
        }
        chunks.push(buffer);
      });
      response.on("end", () => {
        finish({
          status,
          contentType,
          location,
          html: Buffer.concat(chunks).toString("utf8"),
        });
      });
      response.on("aborted", () => fail(new LinkPreviewError("The linked page could not be read.")));
      response.on("error", () => fail(new LinkPreviewError("The linked page could not be read.")));
    });

    let settled = false;
    const timeout = setTimeout(
      () => request.destroy(new LinkPreviewError("The linked page took too long to respond.")),
      REQUEST_TIMEOUT_MS,
    );
    const finish = (result: HtmlResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(result);
    };
    const fail = (error: LinkPreviewError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    };

    request.on("error", () => fail(new LinkPreviewError("The linked page could not be reached.")));
    request.end();
  });
}

function decodeHtml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#\d+|#x[\da-f]+);/gi, (entity) => {
    const lower = entity.toLowerCase();
    const named: Record<string, string> = {
      "&amp;": "&",
      "&apos;": "'",
      "&gt;": ">",
      "&lt;": "<",
      "&nbsp;": " ",
      "&quot;": "\"",
      "&#39;": "'",
    };
    if (named[lower]) return named[lower];

    const codePoint = lower.startsWith("&#x")
      ? parseInt(lower.slice(3, -1), 16)
      : Number(lower.slice(2, -1));
    if (
      !Number.isInteger(codePoint) ||
      codePoint < 0 ||
      codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) return entity;
    return String.fromCodePoint(codePoint);
  });
}

function cleanText(value: string, maxLength: number): string {
  return decodeHtml(value.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function readMetadata(html: string): Map<string, string> {
  const metadata = new Map<string, string>();
  const tags = html.matchAll(/<meta\b[^>]*>/gi);
  for (const [tag] of tags) {
    const attributes = new Map<string, string>();
    const values = tag.slice(5, -1).matchAll(
      /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,
    );
    for (const [, name, doubleQuoted, singleQuoted, unquoted] of values) {
      attributes.set(
        name.toLowerCase(),
        doubleQuoted ?? singleQuoted ?? unquoted ?? "",
      );
    }

    const key = (attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase();
    const content = attributes.get("content");
    if (key && content) metadata.set(key, content);
  }
  return metadata;
}

async function safeImageUrl(value: string, baseUrl: URL): Promise<string | undefined> {
  try {
    const imageUrl = parsePublicUrl(new URL(value, baseUrl).toString());
    await resolvePublicAddress(imageUrl.hostname);
    return imageUrl.toString();
  } catch (error) {
    if (error instanceof LinkPreviewError) return undefined;
    throw error;
  }
}

function readTitle(html: string): string {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  return match ? cleanText(match[1], 300) : "";
}

export async function getLinkPreview(value: string): Promise<LinkPreview> {
  let currentUrl = parsePublicUrl(value);

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const address = await resolvePublicAddress(currentUrl.hostname);
    const response = await requestHtml(currentUrl, address);

    if (response.status >= 300 && response.status < 400) {
      if (!response.location || redirects === MAX_REDIRECTS) {
        throw new LinkPreviewError("The link redirected too many times.");
      }
      try {
        currentUrl = parsePublicUrl(new URL(response.location, currentUrl).toString());
      } catch (error) {
        if (error instanceof LinkPreviewError) throw error;
        throw new LinkPreviewError("The link redirected to an invalid address.");
      }
      continue;
    }

    if (response.status < 200 || response.status >= 300 || !response.html) {
      throw new LinkPreviewError("The linked page does not provide a preview.");
    }

    const metadata = readMetadata(response.html);
    const title = cleanText(
      metadata.get("og:title") ??
        metadata.get("twitter:title") ??
        readTitle(response.html) ??
        currentUrl.hostname,
      300,
    ) || currentUrl.hostname;
    const description = cleanText(
      metadata.get("og:description") ?? metadata.get("twitter:description") ?? "",
      1000,
    );
    const siteName = cleanText(metadata.get("og:site_name") ?? currentUrl.hostname, 200) ||
      currentUrl.hostname;
    const imageCandidate = metadata.get("og:image") ??
      metadata.get("og:image:secure_url") ??
      metadata.get("twitter:image") ??
      "";
    const image = imageCandidate ? await safeImageUrl(imageCandidate, currentUrl) : undefined;

    return { title, description, siteName, ...(image ? { image } : {}) };
  }

  throw new LinkPreviewError("The linked page could not be previewed.");
}
