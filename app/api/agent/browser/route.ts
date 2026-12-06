import { z } from "zod";
import { NextResponse } from "next/server";
import { authErrorResponse, isSameOriginRequest, readJsonBody } from "@/lib/auth-request";
import { closeBrowserSession, executeBrowserAction, touchBrowserSession } from "@/lib/agent-browser";
import { getCurrentUser } from "@/lib/auth";
import { getDatabaseUserId } from "@/lib/notebooks";

export const runtime = "nodejs";

const LocatorSchema = z.object({
  by: z.enum(["text", "role", "label", "placeholder", "css"]),
  target: z.string().min(1).max(240),
  role: z.enum(["button", "link", "menuitem", "tab", "checkbox", "radio", "option", "heading"]).optional(),
});

const BrowserActionSchema = z.discriminatedUnion("name", [
  z.object({
    name: z.literal("browser_navigate"),
    url: z.string().min(1).max(2_048),
  }),
  z.object({
    name: z.literal("browser_click"),
    ...LocatorSchema.shape,
  }).superRefine((value, context) => {
    if (value.by === "role" && !value.role) {
      context.addIssue({ code: "custom", path: ["role"], message: "A role is required." });
    }
  }),
  z.object({
    name: z.literal("browser_fill"),
    by: z.enum(["label", "placeholder", "role", "css"]),
    target: z.string().min(1).max(240),
    value: z.string().max(4_000),
    role: z.enum(["textbox", "combobox", "searchbox", "spinbutton"]).optional(),
  }).superRefine((value, context) => {
    if (value.by === "role" && !value.role) {
      context.addIssue({ code: "custom", path: ["role"], message: "A role is required." });
    }
  }),
  z.object({
    name: z.literal("browser_select"),
    by: z.enum(["label", "role", "css"]),
    target: z.string().min(1).max(240),
    value: z.string().min(1).max(500),
    role: z.literal("combobox").optional(),
  }).superRefine((value, context) => {
    if (value.by === "role" && !value.role) {
      context.addIssue({ code: "custom", path: ["role"], message: "A role is required." });
    }
  }),
  z.object({
    name: z.literal("browser_press"),
    key: z.string().regex(/^[A-Za-z0-9+_-]{1,30}$/),
    by: z.enum(["text", "role", "label", "placeholder", "css"]).optional(),
    target: z.string().min(1).max(240).optional(),
    role: z.enum(["button", "link", "textbox", "combobox", "searchbox"]).optional(),
  }).superRefine((value, context) => {
    if ((value.target && !value.by) || (value.by === "role" && !value.role)) {
      context.addIssue({ code: "custom", message: "Specify a locator and role together." });
    }
  }),
  z.object({
    name: z.literal("browser_scroll"),
    direction: z.enum(["up", "down"]),
    pixels: z.number().int().min(100).max(1_200),
  }),
  z.object({ name: z.literal("browser_snapshot") }),
  z.object({ name: z.literal("browser_touch") }),
]);

function sse(data: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`);
}

function browserErrorMessage(error: unknown): string {
  if (error instanceof Error && (
    error.message.startsWith("Configure BROWSERBASE_API_KEY") ||
    error.message.startsWith("Enter a valid webpage URL") ||
    error.message.startsWith("The browser can only open") ||
    error.message.startsWith("For safety, the cloud browser") ||
    error.message.startsWith("Choose an element role") ||
    error.message.startsWith("The cloud browser did not provide")
  )) {
    return error.message;
  }
  return "The cloud browser could not complete that action. Check the page and target, then try again.";
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to use the cloud browser." }, { status: 401 });
    }
    const body = await readJsonBody(request, 24 * 1024);
    const parsed = BrowserActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "The browser action is invalid." }, { status: 400 });
    }
    const action = parsed.data;
    const userId = await getDatabaseUserId(user.id);
    if (userId === null) {
      return NextResponse.json(
        { error: "Your account profile is not ready. Please sign in again." },
        { status: 409 },
      );
    }
    if (action.name === "browser_touch") {
      await touchBrowserSession(userId);
      return NextResponse.json({ ok: true });
    }

    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (value: unknown) => {
          if (!cancelled) controller.enqueue(sse(value));
        };
        try {
          const result = await executeBrowserAction(
            userId,
            action,
            (session) => send({ type: "session", ...session }),
          );
          send({
            type: "state",
            title: result.title,
            url: result.url,
            snapshot: result.snapshot,
            needsUserControl: result.needsUserControl,
          });
        } catch (error) {
          send({ type: "error", error: browserErrorMessage(error) });
        } finally {
          if (!cancelled) controller.close();
        }
      },
      cancel() {
        cancelled = true;
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please sign in to close the cloud browser." }, { status: 401 });
    }
    const userId = await getDatabaseUserId(user.id);
    if (userId === null) {
      return NextResponse.json({ error: "Your account profile is not ready. Please sign in again." }, { status: 409 });
    }
    await closeBrowserSession(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
