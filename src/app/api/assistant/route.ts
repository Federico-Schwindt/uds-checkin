import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { askAssistant, assistantConfig, AssistantError, recentThreads, threadTurns } from "@/lib/assistant";

// A search-backed answer can take a couple of minutes.
export const maxDuration = 180;

/** The signed-in person's conversations, or one of them in full. */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const cfg = assistantConfig(await getSettings());
  const thread = req.nextUrl.searchParams.get("thread");
  return NextResponse.json(
    {
      enabled: cfg.enabled,
      ready: cfg.enabled && !!cfg.apiKey,
      threads: await recentThreads(session.uid),
      turns: thread ? await threadTurns(session.uid, thread) : [],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { message?: string; threadId?: string };
  const threadId = /^[a-f0-9-]{36}$/.test(body.threadId || "") ? (body.threadId as string) : randomUUID();
  try {
    const turn = await askAssistant({ userId: session.uid, userName: session.name, admin: session.role === "admin", threadId, message: String(body.message || "") });
    return NextResponse.json({ threadId, turn });
  } catch (err) {
    if (err instanceof AssistantError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("assistant failed:", err);
    return NextResponse.json({ error: "The assistant could not answer just now. Try again." }, { status: 500 });
  }
}
