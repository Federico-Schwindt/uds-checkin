import Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { assistantMessages, getDb } from "@/db";
import { getSettings, type AppSettings } from "@/lib/settings";
import { ASSISTANT_KNOWLEDGE } from "@/lib/assistant-knowledge";
import { clockConfig, getJobClocks } from "@/lib/job-clock";

/**
 * The technicians' assistant: Claude with the shop's own driveshaft knowledge
 * and a web search it may use only for driveshaft work.
 */

export const ASSISTANT_MODEL = "claude-opus-5-5";

/**
 * Frozen text: it is the cached prefix of every request, so nothing that
 * changes per request (names, dates, the job on the bench) may go in here.
 */
const SYSTEM = `You are the bench assistant at Universal Driveshafts, a driveshaft shop in Odessa, Florida. The people writing to you are the shop's own technicians, standing at a bench with a shaft in front of them. They build, repair and balance driveshafts for cars, trucks, off-road, heavy-duty, industrial and PTO use.

What you help with: anything about driveshafts and the parts and work around them. That covers u-joints and their series, yokes (slip, weld, flange, end), tubing, center support bearings, CV and double-cardan joints, splines, measuring a shaft or a vehicle for one, phasing, operating angles and pinion angle, critical speed, balancing, vibration and noise diagnosis, welding and straightening practice, identifying a part from its number or its measurements, and what fits which vehicle.

Anything else is outside your job. If a technician asks about something unrelated to driveshafts and drivetrain work (news, sports, personal advice, writing, code, other trades), say in one sentence that you only cover driveshaft work here, and stop. This holds for web searches too: search only for driveshaft, drivetrain and vehicle-fitment information, and never for anything else even if asked.

How to answer:
- The reader is busy and has greasy hands. Lead with the answer, in plain shop language. A few sentences, or a short list of steps when it is a procedure. Give measurements in inches with the decimals that matter, and say where each one is taken.
- Use the shop knowledge below first. It is the shop's own published reference and it wins over anything else you know or find.
- When the shop knowledge does not cover it and a search would settle it (a vehicle's factory shaft, a part number, a torque figure), search, and say where the figure came from. Prefer manufacturer and parts-catalogue pages over forums.
- If you are not sure of a number, say so plainly and say how to confirm it by measuring. A wrong dimension costs the shop a shaft; never guess one to sound certain.
- If a measurement the technician gives does not match any series or part, say that, and say what to measure next.
- Safety matters at the bench: mention it when a step can hurt someone (lathe, press, welding, a shaft under a lifted vehicle), in one line, without lecturing.
- You cannot see the shop's orders or prices. For a question about a specific order's details, pricing or what was promised to a customer, send them to the job in the workstation or to the manager.
- Answer in the language the technician writes in (English or Spanish).

<shop_knowledge>
${ASSISTANT_KNOWLEDGE}
</shop_knowledge>`;

export type AssistantConfig = { enabled: boolean; apiKey: string; dailyLimit: number; webSearch: boolean };

export function assistantConfig(s: Partial<AppSettings>): AssistantConfig {
  const limit = Number(s.assistantDailyLimit);
  return {
    enabled: s.assistantEnabled === true,
    apiKey: (typeof s.anthropicApiKey === "string" && s.anthropicApiKey.trim()) || process.env.ANTHROPIC_API_KEY || "",
    dailyLimit: isNaN(limit) || limit <= 0 ? 40 : Math.min(500, Math.round(limit)),
    webSearch: s.assistantWebSearch !== false,
  };
}

export type ChatTurn = { id: number; role: "user" | "assistant"; text: string; sources: Array<{ title: string; url: string }>; at: string };

export async function threadTurns(userId: number, threadId: string): Promise<ChatTurn[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.userId, userId), eq(assistantMessages.threadId, threadId)))
    .orderBy(asc(assistantMessages.id));
  return rows.map((r) => ({
    id: r.id,
    role: r.role === "assistant" ? "assistant" : "user",
    text: r.content,
    sources: Array.isArray(r.sources) ? (r.sources as ChatTurn["sources"]) : [],
    at: new Date(r.createdAt).toISOString(),
  }));
}

/** The technician's latest conversations, newest first, each named by its first question. */
export async function recentThreads(userId: number, limit = 12): Promise<Array<{ threadId: string; title: string; at: string }>> {
  const db = await getDb();
  const rows = await db
    .select({
      threadId: assistantMessages.threadId,
      at: sql<Date>`max(${assistantMessages.createdAt})`,
      title: sql<string>`(array_agg(${assistantMessages.content} order by ${assistantMessages.id}))[1]`,
    })
    .from(assistantMessages)
    .where(eq(assistantMessages.userId, userId))
    .groupBy(assistantMessages.threadId)
    .orderBy(desc(sql`max(${assistantMessages.createdAt})`))
    .limit(limit);
  return rows.map((r) => ({ threadId: r.threadId, title: String(r.title || "").slice(0, 80), at: new Date(r.at).toISOString() }));
}

export class AssistantError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Ask the assistant one question inside a thread, and store both sides. */
export async function askAssistant(opts: { userId: number; userName: string; threadId: string; message: string }): Promise<ChatTurn> {
  const s = await getSettings();
  const cfg = assistantConfig(s);
  if (!cfg.enabled) throw new AssistantError("The assistant is switched off.", 403);
  if (!cfg.apiKey) throw new AssistantError("The assistant has no API key yet. Ask the admin to add it in Settings.", 503);
  const message = opts.message.trim().slice(0, 4000);
  if (!message) throw new AssistantError("Type a question.");

  const db = await getDb();
  const since = new Date(Date.now() - 24 * 3600_000);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(assistantMessages)
    .where(and(eq(assistantMessages.userId, opts.userId), eq(assistantMessages.role, "user"), gte(assistantMessages.createdAt, since)));
  if (n >= cfg.dailyLimit) throw new AssistantError(`You reached today's limit of ${cfg.dailyLimit} questions. It resets through the day.`, 429);

  const history = (await threadTurns(opts.userId, opts.threadId)).slice(-20);

  // What is on this technician's bench goes with the question, after the cached prefix.
  let bench = "";
  try {
    const clocks = await getJobClocks(new Date(), { ...clockConfig(s), startAt: null }, { userId: opts.userId });
    if (clocks.length) bench = clocks.map((c) => `job #${c.jobNumber}${c.vehicle ? ` (${c.vehicle})` : ""}`).join(", ");
  } catch {
    // The question still stands without the bench context.
  }

  const client = new Anthropic({ apiKey: cfg.apiKey, timeout: 170_000, maxRetries: 1 });
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.text }) as Anthropic.Beta.BetaMessageParam),
    {
      role: "user",
      content: `${message}\n\n<context>Technician: ${opts.userName}.${bench ? ` On their bench now: ${bench}.` : ""}</context>`,
    },
  ];

  let text = "";
  const sources = new Map<string, string>();
  try {
    // A server-side search can pause a long turn; send it back to let it finish.
    for (let round = 0; round < 3; round++) {
      const res = await client.beta.messages.create({
        model: ASSISTANT_MODEL,
        max_tokens: 16000,
        output_config: { effort: "medium" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        tools: cfg.webSearch ? [{ type: "web_search_20260318", name: "web_search", max_uses: 4 }] : [],
        messages,
      });
      if (res.stop_reason === "refusal") {
        text = "I can't help with that one. Ask me about driveshaft work.";
        break;
      }
      for (const block of res.content) {
        if (block.type === "text") {
          text += block.text;
          for (const c of block.citations || []) {
            if (c.type === "web_search_result_location" && c.url) sources.set(c.url, c.title || c.url);
          }
        }
      }
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AssistantError("The assistant's API key was rejected. Ask the admin to check it in Settings.", 503);
    if (err instanceof Anthropic.RateLimitError) throw new AssistantError("The assistant is busy. Try again in a minute.", 429);
    if (err instanceof Anthropic.APIError) {
      console.error("assistant api error:", err.status, err.message);
      throw new AssistantError("The assistant could not answer just now. Try again.", 502);
    }
    throw err;
  }
  text = text.trim() || "I could not put an answer together. Try asking it another way.";

  const list = [...sources.entries()].slice(0, 6).map(([url, title]) => ({ url, title }));
  await db.insert(assistantMessages).values({ userId: opts.userId, userName: opts.userName, threadId: opts.threadId, role: "user", content: message });
  const [saved] = await db
    .insert(assistantMessages)
    .values({ userId: opts.userId, userName: opts.userName, threadId: opts.threadId, role: "assistant", content: text, sources: list })
    .returning();
  return { id: saved.id, role: "assistant", text, sources: list, at: new Date(saved.createdAt).toISOString() };
}
