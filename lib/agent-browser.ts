import "server-only";

import { and, eq } from "drizzle-orm";
import Browserbase, { NotFoundError } from "@browserbasehq/sdk";
import { chromium, type Locator, type Page, type Route } from "playwright-core";
import { db, agentBrowserContexts } from "@/db";

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const SESSION_TIMEOUT_SECONDS = 6 * 60 * 60;
const CONTEXT_SYNC_DELAY_MS = 3_000;
const idleTimers = new Map<number, NodeJS.Timeout>();

type LocatorBy = "text" | "role" | "label" | "placeholder" | "css";

export type BrowserAction =
  | { name: "browser_navigate"; url: string }
  | { name: "browser_click"; by: LocatorBy; target: string; role?: "button" | "link" | "menuitem" | "tab" | "checkbox" | "radio" | "option" | "heading" }
  | { name: "browser_fill"; by: "label" | "placeholder" | "role" | "css"; target: string; value: string; role?: "textbox" | "combobox" | "searchbox" | "spinbutton" }
  | { name: "browser_select"; by: "label" | "role" | "css"; target: string; value: string; role?: "combobox" }
  | { name: "browser_press"; key: string; by?: LocatorBy; target?: string; role?: "button" | "link" | "textbox" | "combobox" | "searchbox" }
  | { name: "browser_scroll"; direction: "up" | "down"; pixels: number }
  | { name: "browser_snapshot" };

export type BrowserSessionPreview = {
  sessionId: string;
  liveViewUrl: string;
};

export type BrowserActionResult = BrowserSessionPreview & {
  title: string;
  url: string;
  snapshot: string;
  needsUserControl: boolean;
};

function getBrowserbase(): Browserbase {
  const apiKey = process.env.BROWSERBASE_API_KEY;
  if (!apiKey) {
    throw new Error("Configure BROWSERBASE_API_KEY to enable cloud browsing.");
  }
  return new Browserbase({ apiKey });
}

async function getOrCreateContext(userId: number): Promise<string> {
  const [existing] = await db
    .select()
    .from(agentBrowserContexts)
    .where(eq(agentBrowserContexts.userId, userId))
    .limit(1);
  if (existing) return existing.contextId;

  const browserbase = getBrowserbase();
  const context = await browserbase.contexts.create({ name: `infolio-user-${userId}` });
  let created: typeof agentBrowserContexts.$inferSelect | undefined;
  try {
    [created] = await db
      .insert(agentBrowserContexts)
      .values({ userId, contextId: context.id })
      .onConflictDoNothing({ target: agentBrowserContexts.userId })
      .returning();
  } catch (error) {
    await browserbase.contexts.delete(context.id);
    throw error;
  }
  if (created) return created.contextId;

  const [winner] = await db
    .select()
    .from(agentBrowserContexts)
    .where(eq(agentBrowserContexts.userId, userId))
    .limit(1);
  if (!winner) {
    await browserbase.contexts.delete(context.id);
    throw new Error("The browser profile could not be saved. Please try again.");
  }
  await browserbase.contexts.delete(context.id);
  return winner.contextId;
}

function clearIdleTimer(userId: number): void {
  const timer = idleTimers.get(userId);
  if (timer) clearTimeout(timer);
  idleTimers.delete(userId);
}

async function closeIdleSession(userId: number, sessionId: string): Promise<void> {
  const [record] = await db
    .select()
    .from(agentBrowserContexts)
    .where(and(
      eq(agentBrowserContexts.userId, userId),
      eq(agentBrowserContexts.sessionId, sessionId),
    ))
    .limit(1);
  if (!record?.sessionId) return;

  const isIdle = !record.lastActivityAt ||
    Date.now() - record.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS;
  if (!isIdle) {
    scheduleIdleClose(userId, sessionId, record.lastActivityAt!.getTime());
    return;
  }

  await releaseSession(getBrowserbase(), sessionId);
  await db
    .update(agentBrowserContexts)
    .set({ sessionId: null, lastActivityAt: new Date() })
    .where(and(
      eq(agentBrowserContexts.userId, userId),
      eq(agentBrowserContexts.sessionId, sessionId),
    ));
  clearIdleTimer(userId);
}

async function releaseSession(browserbase: Browserbase, sessionId: string): Promise<void> {
  try {
    await browserbase.sessions.update(sessionId, { status: "REQUEST_RELEASE" });
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
}

function scheduleIdleClose(userId: number, sessionId: string, lastActivity = Date.now()): void {
  clearIdleTimer(userId);
  const timer = setTimeout(() => {
    void closeIdleSession(userId, sessionId).catch(() => {
      console.error("An idle Browserbase session could not be closed.");
    });
  }, Math.max(0, lastActivity + IDLE_TIMEOUT_MS - Date.now()));
  timer.unref();
  idleTimers.set(userId, timer);
}

async function touchSession(userId: number, sessionId: string): Promise<void> {
  const lastActivityAt = new Date();
  await db
    .update(agentBrowserContexts)
    .set({ lastActivityAt })
    .where(and(
      eq(agentBrowserContexts.userId, userId),
      eq(agentBrowserContexts.sessionId, sessionId),
    ));
  scheduleIdleClose(userId, sessionId, lastActivityAt.getTime());
}

async function getSession(userId: number) {
  const browserbase = getBrowserbase();
  const contextId = await getOrCreateContext(userId);
  const [record] = await db
    .select()
    .from(agentBrowserContexts)
    .where(eq(agentBrowserContexts.userId, userId))
    .limit(1);
  let sessionWasReleased = false;

  if (record?.sessionId) {
    const idle = !record.lastActivityAt ||
      Date.now() - record.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS;
    if (idle) {
      await releaseSession(browserbase, record.sessionId);
      await db
        .update(agentBrowserContexts)
        .set({ sessionId: null, lastActivityAt: new Date() })
        .where(and(
          eq(agentBrowserContexts.userId, userId),
          eq(agentBrowserContexts.sessionId, record.sessionId),
        ));
      clearIdleTimer(userId);
      sessionWasReleased = true;
    } else {
      try {
        const activeSession = await browserbase.sessions.retrieve(record.sessionId);
        if (activeSession.status === "RUNNING" && activeSession.connectUrl) {
          await touchSession(userId, record.sessionId);
          return { session: activeSession, browserbase };
        }
      } catch (error) {
        if (!(error instanceof NotFoundError)) throw error;
      }
      await db
        .update(agentBrowserContexts)
        .set({ sessionId: null, lastActivityAt: new Date() })
        .where(and(
          eq(agentBrowserContexts.userId, userId),
          eq(agentBrowserContexts.sessionId, record.sessionId),
        ));
      clearIdleTimer(userId);
      sessionWasReleased = true;
    }
  }

  if (sessionWasReleased) {
    await new Promise((resolve) => setTimeout(resolve, CONTEXT_SYNC_DELAY_MS));
  } else if (!record?.sessionId && record?.lastActivityAt) {
    const remainingDelay = CONTEXT_SYNC_DELAY_MS - (Date.now() - record.lastActivityAt.getTime());
    if (remainingDelay > 0) {
      await new Promise((resolve) => setTimeout(resolve, remainingDelay));
    }
  }

  const session = await browserbase.sessions.create({
    api_timeout: SESSION_TIMEOUT_SECONDS,
    keepAlive: true,
    browserSettings: {
      context: { id: contextId, persist: true },
      solveCaptchas: false,
      recordSession: true,
      viewport: { width: 1280, height: 800 },
    },
    userMetadata: { app: "infolio", userId: String(userId) },
  });
  await db
    .update(agentBrowserContexts)
    .set({ sessionId: session.id, lastActivityAt: new Date() })
    .where(eq(agentBrowserContexts.userId, userId));
  scheduleIdleClose(userId, session.id);
  return { session, browserbase };
}

function safeUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid webpage URL.");
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new Error("The browser can only open public HTTP or HTTPS webpages.");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const ipv4 = hostname.split(".").map(Number);
  const privateIpv4 = ipv4.length === 4 && ipv4.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) && (
    ipv4[0] === 0 || ipv4[0] === 10 || ipv4[0] === 127 ||
    (ipv4[0] === 169 && ipv4[1] === 254) ||
    (ipv4[0] === 172 && ipv4[1] >= 16 && ipv4[1] <= 31) ||
    (ipv4[0] === 192 && ipv4[1] === 168) ||
    (ipv4[0] === 100 && ipv4[1] >= 64 && ipv4[1] <= 127) ||
    ipv4[0] >= 224
  );
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    !hostname.includes(".") ||
    privateIpv4 ||
    hostname.includes(":")
  ) {
    throw new Error("For safety, the cloud browser can only open publicly reachable websites.");
  }

  return url.toString();
}

function targetLocator(page: Page, by: LocatorBy, target: string, role?: string): Locator {
  if (by === "text") return page.getByText(target, { exact: false }).first();
  if (by === "label") return page.getByLabel(target, { exact: false }).first();
  if (by === "placeholder") return page.getByPlaceholder(target, { exact: false }).first();
  if (by === "css") return page.locator(target).first();
  if (!role) throw new Error("Choose an element role when locating an element by role.");
  return page.getByRole(role as Parameters<Page["getByRole"]>[0], {
    name: target,
    exact: false,
  }).first();
}

function cleanPageUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of [...url.searchParams.keys()]) {
      if (/token|secret|password|auth|session|code|key/i.test(key)) {
        url.searchParams.set(key, "[redacted]");
      }
    }
    return url.toString();
  } catch {
    return "";
  }
}

async function pageState(page: Page): Promise<{
  title: string;
  url: string;
  snapshot: string;
  needsUserControl: boolean;
}> {
  const title = await page.title();
  const url = cleanPageUrl(page.url());
  const passwordFields = await page.locator('input[type="password"]').count();
  const challenge = await page.locator(
    'iframe[src*="captcha" i], [class*="captcha" i], [id*="captcha" i], [data-sitekey]',
  ).count();
  const formFields = await page.locator('input:not([type="hidden"]), button').count();
  const body = await page.locator("body").innerText({ timeout: 5_000 });
  const path = new URL(page.url()).pathname;
  const needsUserControl = passwordFields > 0 || challenge > 0 ||
    /verify you are human|prove you are human|captcha challenge|robot check/i.test(body) ||
    (formFields > 0 && /login|log-in|sign-?in|auth/i.test(`${path} ${title}`));

  return {
    title,
    url,
    snapshot: needsUserControl ? "" : body.slice(0, 6_500),
    needsUserControl,
  };
}

export async function executeBrowserAction(
  userId: number,
  action: BrowserAction,
  onSession: (preview: BrowserSessionPreview) => void,
): Promise<BrowserActionResult> {
  const { session, browserbase } = await getSession(userId);
  const liveView = await browserbase.sessions.debug(session.id, { expiresIn: SESSION_TIMEOUT_SECONDS });
  const liveViewUrl = new URL(liveView.debuggerFullscreenUrl);
  liveViewUrl.searchParams.set("navbar", "false");
  const preview = { sessionId: session.id, liveViewUrl: liveViewUrl.toString() };
  onSession(preview);

  if (!session.connectUrl) {
    throw new Error("The cloud browser session could not be connected.");
  }
  const browser = await chromium.connectOverCDP(session.connectUrl);
  try {
    const context = browser.contexts()[0];
    if (!context) throw new Error("The cloud browser did not provide a browser context.");
    const enforcePublicDestinations = async (route: Route) => {
      try {
        safeUrl(route.request().url());
      } catch {
        await route.abort();
        return;
      }
      await route.continue();
    };
    await context.route("**/*", enforcePublicDestinations);
    let page = context.pages().at(-1) ?? await context.newPage();

    try {
      if (action.name === "browser_navigate") {
        await page.goto(safeUrl(action.url), { waitUntil: "domcontentloaded", timeout: 30_000 });
      } else if (action.name === "browser_click") {
        await targetLocator(page, action.by, action.target, action.role).click({ timeout: 8_000 });
      } else if (action.name === "browser_fill") {
        const target = targetLocator(page, action.by, action.target, action.role);
        const type = await target.getAttribute("type", { timeout: 8_000 });
        if (type?.toLowerCase() === "password") {
          return {
            ...preview,
            title: await page.title(),
            url: cleanPageUrl(page.url()),
            snapshot: "",
            needsUserControl: true,
          };
        }
        await target.fill(action.value, { timeout: 8_000 });
      } else if (action.name === "browser_select") {
        await targetLocator(page, action.by, action.target, action.role)
          .selectOption({ label: action.value }, { timeout: 8_000 });
      } else if (action.name === "browser_press") {
        if (action.target && action.by) {
          await targetLocator(page, action.by, action.target, action.role).press(action.key, { timeout: 8_000 });
        } else {
          await page.keyboard.press(action.key);
        }
      } else if (action.name === "browser_scroll") {
        await page.mouse.wheel(0, action.direction === "down" ? action.pixels : -action.pixels);
      }

      page = context.pages().at(-1) ?? page;
      const state = await pageState(page);
      await touchSession(userId, session.id);
      return { ...preview, ...state };
    } finally {
      await context.unroute("**/*", enforcePublicDestinations);
    }
  } finally {
    await browser.close();
  }
}

export async function touchBrowserSession(userId: number): Promise<void> {
  const [record] = await db
    .select()
    .from(agentBrowserContexts)
    .where(eq(agentBrowserContexts.userId, userId))
    .limit(1);
  if (!record?.sessionId) return;
  const idle = !record.lastActivityAt ||
    Date.now() - record.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS;
  if (idle) {
    await closeIdleSession(userId, record.sessionId);
    return;
  }
  await touchSession(userId, record.sessionId);
}

export async function closeBrowserSession(userId: number): Promise<void> {
  const [record] = await db
    .select()
    .from(agentBrowserContexts)
    .where(eq(agentBrowserContexts.userId, userId))
    .limit(1);
  if (!record?.sessionId) return;

  clearIdleTimer(userId);
  await releaseSession(getBrowserbase(), record.sessionId);
  await db
    .update(agentBrowserContexts)
    .set({ sessionId: null, lastActivityAt: new Date() })
    .where(and(
      eq(agentBrowserContexts.userId, userId),
      eq(agentBrowserContexts.sessionId, record.sessionId),
    ));
}
