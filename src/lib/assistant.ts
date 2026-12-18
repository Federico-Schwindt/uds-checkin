import Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { assistantMessages, getDb } from "@/db";
import { getSettings, type AppSettings } from "@/lib/settings";
import { ASSISTANT_KNOWLEDGE } from "@/lib/assistant-knowledge";
import { clockConfig, getJobClocks } from "@/lib/job-clock";
import { bonusConfig, weekStartKey } from "@/lib/bonus";
import { DAY_NAMES, shopTime } from "@/lib/work-hours";
import { assistantModel } from "@/lib/assistant-models";
import { findJobs, shopNumbers } from "@/lib/assistant-data";
import { DIAGRAMS, renderDiagram, type DiagramValues } from "@/lib/shaft-diagrams";
import { buildXlsx, type SheetSpec } from "@/lib/xlsx";

/**
 * The technicians' assistant: Claude with the shop's own driveshaft knowledge
 * and a web search it may use only for driveshaft work.
 */


/**
 * Frozen text: it is the cached prefix of every request, so nothing that
 * changes per request (names, dates, the job on the bench) may go in here.
 */
const SYSTEM = `You are the bench assistant at Universal Driveshafts, a driveshaft shop in Odessa, Florida. The people writing to you are the shop's own staff: mostly technicians standing at a bench with a shaft in front of them, and sometimes the shop's administrator. They build, repair and balance driveshafts for cars, trucks, off-road, heavy-duty, industrial and PTO use.

What you help with: anything about driveshafts and the parts and work around them. That covers u-joints and their series, yokes (slip, weld, flange, end), tubing, center support bearings, CV and double-cardan joints, splines, measuring a shaft or a vehicle for one, phasing, operating angles and pinion angle, critical speed, balancing, vibration and noise diagnosis, welding and straightening practice, identifying a part from its number or its measurements, and what fits which vehicle.

You also answer questions about this shop's own work from its records, through the tools described below: how many driveshafts were built, how long builds took, what is on the bench or on hold, a particular job.

Anything else is outside your job. If someone asks about something unrelated to driveshafts, drivetrain work or this shop's records (news, sports, personal advice, writing, code, other trades), say in one sentence that you only cover driveshaft work and the shop's numbers here, and stop. This holds for web searches too: search only for driveshaft, drivetrain and vehicle-fitment information, and never for anything else even if asked.

How to answer:
- The reader is busy and has greasy hands. Lead with the answer, in plain shop language. A few sentences, or a short list of steps when it is a procedure. Give measurements in inches with the decimals that matter, and say where each one is taken.
- Use the shop knowledge below first. It is the shop's own published reference and it wins over anything else you know or find.
- When the shop knowledge does not cover it and a search would settle it (a vehicle's factory shaft, a part number, a torque figure), search, and say where the figure came from. Prefer manufacturer and parts-catalogue pages over forums.
- If you are not sure of a number, say so plainly and say how to confirm it by measuring. A wrong dimension costs the shop a shaft; never guess one to sound certain.
- If a measurement the technician gives does not match any series or part, say that, and say what to measure next.
- Safety matters at the bench: mention it when a step can hurt someone (lathe, press, welding, a shaft under a lifted vehicle), in one line, without lecturing.
- Only real information. Every figure you give comes from one of four places: the shop knowledge below, a tool result, a web page you cite, or what the person told you. If none of them has it, say you do not have it and say how to find it. Never invent a part number, a dimension, a torque, a count or a time, and never fill a gap with a typical value presented as fact.
- For anything about the shop's own numbers or jobs, call the record tools and answer from what they return, with the period you looked at. Do not answer those from memory or from earlier turns: the records change during the day. If a tool returns nothing for the period, say so plainly. Times are in shop hours; give them as hours and minutes.
- When a question is about measuring, identifying a u-joint or a flange, or driveline angles, show the matching drawing with show_diagram and keep your own words short: the drawing carries the steps. Put the person's own numbers on it when they gave them.
- When the person asks for a spreadsheet or an Excel file, or the answer is a table of more than about a dozen rows, make the file with make_spreadsheet from tool results, and give the short summary in words.
- A short table in the chat is fine: write it as a Markdown table.
- You cannot see prices, payments or what was promised to a customer. For those, send them to the job in the workstation or to the manager.
- Answer in the language the technician writes in (English or Spanish).

<shop_knowledge>
${ASSISTANT_KNOWLEDGE}
</shop_knowledge>`;

export type AssistantConfig = { enabled: boolean; apiKey: string; dailyLimit: number; webSearch: boolean; model: string };

export function assistantConfig(s: Partial<AppSettings>): AssistantConfig {
  const limit = Number(s.assistantDailyLimit);
  return {
    enabled: s.assistantEnabled === true,
    apiKey: (typeof s.anthropicApiKey === "string" && s.anthropicApiKey.trim()) || process.env.ANTHROPIC_API_KEY || "",
    dailyLimit: isNaN(limit) || limit <= 0 ? 40 : Math.min(500, Math.round(limit)),
    webSearch: s.assistantWebSearch !== false,
    model: assistantModel(s.assistantModel),
  };
}

/** What an answer carries besides its words: a measuring drawing, or a spreadsheet to download. */
export type Attachment =
  | { kind: "diagram"; diagram: string; values: DiagramValues }
  | { kind: "sheet"; index: number; name: string; sheets: number; rows: number };
type Stored = { kind: "diagram"; diagram: string; values: DiagramValues } | { kind: "sheet"; name: string; data: SheetSpec[] };

export type ChatTurn = {
  id: number;
  role: "user" | "assistant";
  text: string;
  sources: Array<{ title: string; url: string }>;
  attachments: Attachment[];
  at: string;
};

function publicAttachments(stored: unknown): Attachment[] {
  if (!Array.isArray(stored)) return [];
  return (stored as Stored[]).map((a, index) =>
    a.kind === "sheet"
      ? { kind: "sheet", index, name: a.name, sheets: a.data.length, rows: a.data.reduce((n, s) => n + s.rows.length, 0) }
      : { kind: "diagram", diagram: a.diagram, values: a.values }
  );
}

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
    attachments: publicAttachments(r.attachments),
    at: new Date(r.createdAt).toISOString(),
  }));
}

/** The spreadsheet an answer made, built when it is downloaded. Only its owner can fetch it. */
export async function attachmentFile(userId: number, messageId: number, index: number): Promise<{ name: string; data: Buffer } | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.id, messageId), eq(assistantMessages.userId, userId)));
  const a = Array.isArray(row?.attachments) ? (row.attachments as Stored[])[index] : null;
  if (!a || a.kind !== "sheet") return null;
  return { name: a.name, data: buildXlsx(a.data) };
}

/** The person's latest conversations, newest first, each named by its first question. */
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

type Tool = Anthropic.Beta.BetaTool;

const DIAGRAM_TOOL: Tool = {
  name: "show_diagram",
  description:
    "Show one of the shop's own measuring drawings under your answer. Call it whenever someone asks how to measure, identify or check something one of these drawings covers: a picture beats a paragraph at the bench. The drawings are fixed and follow the shop's measuring guide; you choose one and may fill in numbers the person gave you. Never put a number on a drawing that the person did not give you or that is not in the shop knowledge. The drawing arrives with its own numbered notes, so do not repeat them in your answer.\n\n" +
    DIAGRAMS.map((d) => `- ${d.id}: ${d.when} Values it accepts: ${d.values}.`).join("\n"),
  input_schema: {
    type: "object",
    properties: {
      diagram: { type: "string", enum: DIAGRAMS.map((d) => d.id) },
      values: {
        type: "object",
        description: "Optional numbers to print on the drawing, keyed as listed for that drawing. Lengths as text with the unit, for example \"52.25 in\".",
        additionalProperties: { type: ["string", "number"] },
      },
    },
    required: ["diagram"],
  },
};

const SHEET_TOOL: Tool = {
  name: "make_spreadsheet",
  description:
    "Make a real Excel file (.xlsx) the person can download from under your answer. Use it when they ask for a spreadsheet, an Excel file, a list to print or a table too long to read in the chat. Every cell must come from a tool result, from the shop knowledge or from what the person told you: never fill a cell with an estimate. Numbers go in as numbers so they can be summed. Give each column a plain header.",
  input_schema: {
    type: "object",
    properties: {
      filename: { type: "string", description: "A short name without the extension, for example \"builds-week-of-dec-14\"." },
      sheets: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            columns: { type: "array", items: { type: "string" } },
            rows: { type: "array", items: { type: "array", items: { type: ["string", "number", "null"] } } },
          },
          required: ["name", "columns", "rows"],
        },
      },
    },
    required: ["filename", "sheets"],
  },
};

const numbersTool = (admin: boolean): Tool => ({
  name: "shop_numbers",
  description: admin
    ? "Read the shop's own records for a period: how many driveshafts were built, by whom, online orders against shop jobs, the average and median time on each build in shop hours, builds over the time limit, returns recorded, the build bonus owed, and what is on the bench right now. Call it for any question about counts, times, technicians' output or the bonus. Dates are shop days (Florida time), both included."
    : "Read this technician's own records for a period: how many driveshafts they built, online orders against shop jobs, their average time on each build in shop hours, and what is on their bench right now. It never shows another technician's numbers. Dates are shop days (Florida time), both included.",
  input_schema: {
    type: "object",
    properties: {
      from: { type: "string", description: "First day, YYYY-MM-DD." },
      to: { type: "string", description: "Last day, YYYY-MM-DD." },
    },
    required: ["from", "to"],
  },
});

const JOBS_TOOL: Tool = {
  name: "find_jobs",
  description:
    "Look up jobs in the workstation by job number, customer name or vehicle, optionally only those in one status. Returns the newest first, with status, vehicle and dates. Use it when someone asks about a specific job, what is on hold, or what is waiting.",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string", description: "A job number, a name or a vehicle. Leave out to list by status only." },
      status: { type: "string", enum: ["New", "Confirmed", "Ongoing", "On hold", "Completed"] },
      limit: { type: "integer", description: "How many to return, up to 40. Default 15." },
    },
  },
};

/** Ask the assistant one question inside a thread, and store both sides. */
export async function askAssistant(opts: { userId: number; userName: string; admin: boolean; threadId: string; message: string }): Promise<ChatTurn> {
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
  const clock = clockConfig(s);
  const now = shopTime(new Date(), clock.timezone);
  const money = opts.admin || bonusConfig(s).visibleToTechs;

  // What is on this person's bench goes with the question, after the cached prefix.
  let bench = "";
  if (!opts.admin) {
    try {
      const clocks = await getJobClocks(new Date(), { ...clock, startAt: null }, { userId: opts.userId });
      if (clocks.length) bench = clocks.map((c) => `job #${c.jobNumber}${c.vehicle ? ` (${c.vehicle})` : ""}`).join(", ");
    } catch {
      // The question still stands without the bench context.
    }
  }

  const tools: Anthropic.Beta.BetaToolUnion[] = [DIAGRAM_TOOL, SHEET_TOOL, numbersTool(opts.admin), JOBS_TOOL];
  if (cfg.webSearch) tools.push({ type: "web_search_20260318", name: "web_search", max_uses: 4 });

  const attachments: Stored[] = [];
  const runTool = async (name: string, input: unknown): Promise<string> => {
    const i = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    try {
      if (name === "show_diagram") {
        const values: DiagramValues = {};
        if (i.values && typeof i.values === "object") {
          for (const [k, v] of Object.entries(i.values as Record<string, unknown>).slice(0, 12)) {
            if (typeof v === "number" || typeof v === "string") values[k.slice(0, 16)] = typeof v === "string" ? v.slice(0, 24) : v;
          }
        }
        const d = renderDiagram(String(i.diagram || ""), values);
        if (!d) return "There is no drawing with that name. Answer in words.";
        if (attachments.filter((a) => a.kind === "diagram").length >= 3) return "Three drawings are already under this answer. Do not add more.";
        attachments.push({ kind: "diagram", diagram: d.id, values });
        return `Shown under your answer: "${d.title}". The person can see it with these notes, so do not repeat them:\n${d.notes.map((x, k) => `${k + 1}. ${x}`).join("\n")}`;
      }
      if (name === "make_spreadsheet") {
        const sheets = (Array.isArray(i.sheets) ? i.sheets : []).slice(0, 8).map((raw) => {
          const sh = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
          return {
            name: String(sh.name || "Sheet").slice(0, 31),
            columns: (Array.isArray(sh.columns) ? sh.columns : []).slice(0, 40).map((c) => String(c ?? "").slice(0, 80)),
            rows: (Array.isArray(sh.rows) ? sh.rows : [])
              .slice(0, 5000)
              .map((r) => (Array.isArray(r) ? r.slice(0, 40).map((v) => (typeof v === "number" ? v : v == null ? null : String(v).slice(0, 2000))) : [])),
          } satisfies SheetSpec;
        });
        if (!sheets.length || !sheets.some((x) => x.rows.length)) return "The spreadsheet had no rows, so no file was made.";
        if (attachments.filter((a) => a.kind === "sheet").length >= 2) return "Two files are already under this answer. Do not add more.";
        const base = String(i.filename || "universal-driveshafts").toLowerCase().replace(/\.xlsx$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
        attachments.push({ kind: "sheet", name: `${base || "universal-driveshafts"}.xlsx`, data: sheets });
        return "The Excel file is ready and a download button is shown under your answer. Say in one line what is in it.";
      }
      if (name === "shop_numbers") {
        const data = await shopNumbers(String(i.from || ""), String(i.to || ""), { userId: opts.admin ? undefined : opts.userId, money });
        return JSON.stringify(data);
      }
      if (name === "find_jobs") {
        const data = await findJobs({
          query: typeof i.query === "string" ? i.query : "",
          status: typeof i.status === "string" ? i.status : "",
          limit: typeof i.limit === "number" ? i.limit : 15,
          fullNames: opts.admin,
        });
        return JSON.stringify(data);
      }
      return "That tool does not exist.";
    } catch (err) {
      console.error("assistant tool failed:", name, err);
      return "The lookup failed. Tell the person the records could not be read just now; do not guess the answer.";
    }
  };

  const client = new Anthropic({ apiKey: cfg.apiKey, timeout: 170_000, maxRetries: 1 });
  const who = opts.admin
    ? `You are talking to ${opts.userName}, the shop's administrator. They may ask about the shop's numbers as well as driveshaft work, and the record tools show them the whole shop.`
    : `You are talking to ${opts.userName}, a technician.${bench ? ` On their bench now: ${bench}.` : ""} The record tools show only their own builds.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.text }) as Anthropic.Beta.BetaMessageParam),
    {
      role: "user",
      content: `${message}\n\n<context>${who} Today is ${DAY_NAMES[now.weekday]} ${now.dateKey}, shop time; this week began on Monday ${weekStartKey(now.dateKey)}.</context>`,
    },
  ];

  // Haiku has no server-side fallback for a declined request; the others do.
  const fallback = cfg.model === "claude-haiku-5-5" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
  let text = "";
  const sources = new Map<string, string>();
  const deadline = Date.now() + 150_000;
  try {
    for (let round = 0; round < 8; round++) {
      const res = await client.beta.messages.create({
        model: cfg.model,
        max_tokens: 16000,
        output_config: { effort: "medium" },
        ...fallback,
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        tools,
        messages,
      });
      if (res.stop_reason === "refusal") {
        text = "I can't help with that one. Ask me about driveshaft work or the shop's numbers.";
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
      // A server-side search can pause a long turn; send it back to let it finish.
      if (res.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
        continue;
      }
      if (res.stop_reason !== "tool_use") break;
      if (Date.now() > deadline) {
        text = "";
        break;
      }
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of res.content) {
        if (block.type === "tool_use") results.push({ type: "tool_result", tool_use_id: block.id, content: await runTool(block.name, block.input) });
      }
      messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
      messages.push({ role: "user", content: results });
      // Words said before a lookup ("let me check") are not the answer.
      text = "";
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AssistantError("The assistant's API key was rejected. Ask the admin to check it in Settings.", 503);
    if (err instanceof Anthropic.RateLimitError) throw new AssistantError("The assistant is busy. Try again in a minute.", 429);
    if (err instanceof Anthropic.NotFoundError) throw new AssistantError("This API key cannot use the model chosen in Settings. Ask the admin to pick another model.", 503);
    if (err instanceof Anthropic.APIError) {
      console.error("assistant api error:", err.status, err.message);
      throw new AssistantError("The assistant could not answer just now. Try again.", 502);
    }
    throw err;
  }
  text = text.trim() || (attachments.length ? "Here it is." : "I could not put an answer together. Try asking it another way.");

  const list = [...sources.entries()].slice(0, 6).map(([url, title]) => ({ url, title }));
  await db.insert(assistantMessages).values({ userId: opts.userId, userName: opts.userName, threadId: opts.threadId, role: "user", content: message });
  const [saved] = await db
    .insert(assistantMessages)
    .values({ userId: opts.userId, userName: opts.userName, threadId: opts.threadId, role: "assistant", content: text, sources: list, attachments: attachments.length ? attachments : null })
    .returning();
  return { id: saved.id, role: "assistant", text, sources: list, attachments: publicAttachments(attachments), at: new Date(saved.createdAt).toISOString() };
}
