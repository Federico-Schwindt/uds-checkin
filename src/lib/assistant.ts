import Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { assistantMessages, getDb } from "@/db";
import { getSettings, type AppSettings } from "@/lib/settings";
import { ASSISTANT_KNOWLEDGE } from "@/lib/assistant-knowledge";
import { clockConfig, getJobClocks } from "@/lib/job-clock";
import { bonusConfig, weekStartKey } from "@/lib/bonus";
import { DAY_NAMES, shopTime } from "@/lib/work-hours";
import { assistantModel } from "@/lib/assistant-models";
import { criticalSpeed, findJobs, jobDetails, shopNumbers } from "@/lib/assistant-data";
import { STORE_PARTS, STORE_SHEETS, storeDrawing } from "@/lib/store-diagrams";
import { storeCall, type StoreChange, type StoreSet } from "@/lib/store-catalog";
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
- When a question is about measuring, identifying or ordering a part or a shaft, or about driveline angles, show the matching drawing with show_diagram and keep your own words short, referring to the drawing's letters. Put the person's own numbers on it when they gave them. When the library has no drawing for what they need, draw it yourself with draw_diagram, to the house style, rather than describing it in words.
- For critical speed, call critical_speed: do not do that arithmetic yourself.
- For anything about what the store sells, a price or stock, call store_part. When the administrator asks to change a price, a stock count or a measurement, call store_propose_change with exactly the values they gave: it only prepares the change, and they confirm it on the card. If "Stock status" appears among the changes, point it out, because it changes what shoppers see.
- For "what did we build for this vehicle before" or anything about a past job, use find_jobs and then job_details, and answer from what the job records. If a field was left empty on the job, say it was not recorded.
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
type Shown =
  | { kind: "diagram"; diagram: string; values: DiagramValues }
  /** One of the store's own drawings, with the person's numbers beside its letters. */
  | { kind: "store"; id: string; values: Record<string, string> }
  /** A drawing the assistant made itself because the library had none. */
  | { kind: "drawn"; title: string; svg: string; legend: Array<{ letter: string; label: string }>; notes: string[] };
/** A change to a product in the store that the administrator still has to confirm, or has. Nothing is written before the click. */
type Change = {
  kind: "change";
  productId: number;
  sku: string;
  name: string;
  changes: StoreChange[];
  set: StoreSet;
  state: "pending" | "done" | "cancelled" | "undone";
  backup?: string;
};
export type Attachment = Shown | { kind: "sheet"; index: number; name: string; sheets: number; rows: number } | (Omit<Change, "set" | "backup"> & { index: number });
type Stored = Shown | { kind: "sheet"; name: string; data: SheetSpec[] } | Change;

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
      : a.kind === "change"
        ? { kind: "change", index, productId: a.productId, sku: a.sku, name: a.name, changes: a.changes, state: a.state }
        : a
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

/**
 * The administrator's click on a proposed store change: confirm writes it (the store backs the product up first),
 * cancel drops it, undo puts the product back from that backup. Only the admin the change was proposed to can act.
 */
export async function resolveChange(userId: number, userName: string, messageId: number, index: number, action: "confirm" | "cancel" | "undo"): Promise<{ ok: boolean; error?: string; attachment?: Attachment }> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.id, messageId), eq(assistantMessages.userId, userId)));
  const list = Array.isArray(row?.attachments) ? [...(row.attachments as Stored[])] : [];
  const a = list[index];
  if (!a || a.kind !== "change") return { ok: false, error: "That change is no longer here." };
  let next: Change;
  if (action === "cancel") {
    if (a.state !== "pending") return { ok: false, error: "That change was already answered." };
    next = { ...a, state: "cancelled" };
  } else if (action === "confirm") {
    if (a.state !== "pending") return { ok: false, error: "That change was already answered." };
    const r = await storeCall({ op: "update", id: a.productId, set: a.set, by: userName });
    if (!r.ok) return { ok: false, error: String(r.data.error) };
    if (r.data.written !== true) return { ok: false, error: String(r.data.note || "The store changed nothing.") };
    next = { ...a, state: "done", backup: String(r.data.backup || ""), changes: (r.data.changes as StoreChange[]) || a.changes };
  } else {
    if (a.state !== "done" || !a.backup) return { ok: false, error: "There is nothing to undo here." };
    const r = await storeCall({ op: "undo", backup: a.backup, by: userName });
    if (!r.ok) return { ok: false, error: String(r.data.error) };
    next = { ...a, state: "undone" };
  }
  list[index] = next;
  await db.update(assistantMessages).set({ attachments: list }).where(eq(assistantMessages.id, messageId));
  return { ok: true, attachment: publicAttachments(list)?.[index] };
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

const LIBRARY =
  "Part drawings, with the same letters as the store's catalog tables:\n" +
  STORE_PARTS.map((p) => `- part:${p.slug} (${p.name}): ${p.legend.map((l) => `${l.letter} ${l.label}`).join(", ")}`).join("\n") +
  "\n\nDriveshaft measuring sheets from the store's designer. Pick the one whose ends match the shaft:\n" +
  STORE_SHEETS.map((x) => `- shaft:${x.id}: ${x.pieces === 2 ? "two-piece" : "one-piece"}, front ${x.front}, rear ${x.rear}${x.middle ? `, ${x.middle}` : ""}. ${x.legend.map((l) => `${l.letter} ${l.label}`).join("; ")}`).join("\n") +
  "\n\nWorked out from readings:\n" +
  DIAGRAMS.map((d) => `- ${d.id}: ${d.when} Values: ${d.values}.`).join("\n");

const DIAGRAM_TOOL: Tool = {
  name: "show_diagram",
  description:
    "Show one of the shop's own technical drawings under your answer. These are the drawings from universaldriveshafts.com, so the letters match the store's tables and designer. Call it whenever someone asks how to measure, identify or order a part or a shaft: a picture beats a paragraph at the bench. In your answer, refer to the measurements by the drawing's letters. You may put numbers beside the letters with values, keyed by letter; only numbers the person gave you or that a tool or the shop knowledge states. If nothing here fits what they need, use draw_diagram instead.\n\n" +
    LIBRARY,
  input_schema: {
    type: "object",
    properties: {
      diagram: { type: "string", description: "An id from the list, exactly as written: part:<slug>, shaft:<id>, or angles." },
      values: {
        type: "object",
        description: "Optional numbers, keyed by the drawing's letter (for angles: trans, shaft, pinion). Lengths as text with the unit, for example \"52.25 in\".",
        additionalProperties: { type: ["string", "number"] },
      },
    },
    required: ["diagram"],
  },
};

const DRAW_TOOL: Tool = {
  name: "draw_diagram",
  description:
    "Draw a technical diagram yourself, as SVG, when no drawing in show_diagram covers what the person needs (a procedure, a setup, a comparison, a part the library lacks). It is shown under your answer, marked as drawn by you. Take the time to make it good: this is a drawing a technician will work from.\n\n" +
    "Accuracy: draw only what you know to be true of the part or procedure. Show geometry and relationships correctly (what is concentric, what is parallel, where a measurement starts and ends). Never print a dimension, angle, torque or part number that did not come from the person, a tool result, the shop knowledge or a page you cite; use letters and explain them in the legend instead. It is schematic: say so only through the caption the app adds, not in the drawing.\n\n" +
    "House style, matching the store's drawings: an engineering catalog drawing in orthographic views (side, end, or section), never a cartoon or an icon. viewBox \"0 0 960 H\" with H between 320 and 640, white background, generous margins. Parts: fill #eef1f6, stroke #1b2433, stroke-width 1.5, round joins. Cut faces in a section: 45 degree hatch, lines #76839a 0.7 wide on #e9edf3. Hidden edges: #5c6879, 0.8 wide, dashed 4.5 2.5. Centerlines: #8d98aa, 0.6 wide, dash 14 3 2.5 3, running a little past the part. Dimension lines: #1246AB, 0.9 wide, thin extension lines, solid arrowheads, and in the middle of each a letter badge (white circle r 11, 1.4 blue stroke, the letter in blue, 11.5px, weight 600). Leaders to features end in a small arrowhead on the feature and a letter badge at the other end. Text in Arial, 12px or larger, #1b2433; view captions in small capitals #5c6879. Nothing may overlap: lay out the views first, then stack dimension lines outside the part with at least 26 units between them. No decoration: no drop shadows, glows, background panels, emoji or color beyond those named, plus #E11B22 only to mark a reference point or a fault.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "What the drawing shows, in a few words." },
      svg: { type: "string", description: "The complete <svg> element, with xmlns and viewBox. Plain SVG shapes and text only: no scripts, images, links or foreignObject." },
      legend: {
        type: "array",
        description: "What each letter in the drawing means.",
        items: { type: "object", properties: { letter: { type: "string" }, label: { type: "string" } }, required: ["letter", "label"] },
      },
      notes: { type: "array", items: { type: "string" }, description: "Short numbered steps or cautions to print under the drawing. Optional." },
    },
    required: ["title", "svg"],
  },
};

const SPEED_TOOL: Tool = {
  name: "critical_speed",
  description:
    "Work out a driveshaft tube's critical speed and its 80 percent safe limit with the formula from the shop's tubing guide. Always use this for a critical speed question instead of calculating it yourself. Give the highest shaft RPM too when you know it, and it says whether the tube is safe and the longest tube that would be.",
  input_schema: {
    type: "object",
    properties: {
      od: { type: "number", description: "Tube outside diameter, inches." },
      wall: { type: "number", description: "Tube wall thickness, inches." },
      length: { type: "number", description: "Tube length between supports, inches." },
      rpm: { type: "number", description: "Highest shaft RPM it will see. Optional." },
    },
    required: ["od", "wall", "length"],
  },
};

const STORE_FIND_TOOL: Tool = {
  name: "store_part",
  description:
    "Look a part up in the store's live catalog (universaldriveshafts.com): its price, how many are in stock, and its measurements as the store lists them. Give a SKU for one part in full, or words to search by part number or name (up to 10 matches, without measurements). Use it for \"do we have it\", \"how much is it\", and \"what does the store say this part measures\". Never state a price or a stock count from memory.",
  input_schema: {
    type: "object",
    properties: {
      sku: { type: "string", description: "The exact SKU, for one part with its measurements." },
      search: { type: "string", description: "Part number or words, when you do not have the exact SKU." },
    },
  },
};

const STORE_CHANGE_TOOL: Tool = {
  name: "store_propose_change",
  description:
    "Propose a change to one product in the store: its regular price, its stock count, or its measurements. This writes nothing. It puts a card under your answer showing the before and after, and the administrator presses Confirm on it; the store then saves a backup of the product and makes the change, and the card offers Undo. Look the part up with store_part first so you have its exact SKU and the keys of its measurements. Use only values the administrator gave you in this conversation: never work out or guess a new price, count or measurement yourself, and ask when the request is unclear (which part, which number). One product per call.",
  input_schema: {
    type: "object",
    properties: {
      sku: { type: "string", description: "The product's exact SKU." },
      regular_price: { type: "number", description: "New regular price in dollars." },
      stock: { type: "integer", description: "New stock count." },
      measurements: {
        type: "object",
        description: "Measurements to change, by the key store_part returned (for example pa_series). An empty value removes the measurement.",
        additionalProperties: { type: "string" },
      },
    },
    required: ["sku"],
  },
};

const JOB_TOOL: Tool = {
  name: "job_details",
  description:
    "Read everything recorded on one job by its number: the vehicle, the complaint, the work asked for, the shaft type, material, u-joint, measurements, notes, who moved it through each status and the shop time it took. Use it after find_jobs when someone asks what was built for a vehicle before, or about one job. It has no prices.",
  input_schema: { type: "object", properties: { job: { type: "string", description: "The job number." } }, required: ["job"] },
};

/** What the assistant drew is shown as an image, so nothing in it can run; this keeps it small and well-formed too. */
function cleanSvg(raw: string): string {
  let svg = raw.trim();
  const start = svg.indexOf("<svg");
  const end = svg.lastIndexOf("</svg>");
  if (start < 0 || end < 0) return "";
  svg = svg.slice(start, end + 6);
  if (svg.length > 90_000 || !/viewBox\s*=/.test(svg)) return "";
  svg = svg
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<(foreignObject|iframe|image|a|use|animate|set)\b[\s\S]*?(\/>|<\/\1\s*>)/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/\s(xlink:href|href)\s*=\s*("[^"#][^"]*"|'[^'#][^']*')/gi, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*['"]?\s*(?!#)[^)]*\)/gi, "none");
  if (!/^<svg[^>]*xmlns=/.test(svg)) svg = svg.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  return svg;
}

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

  const tools: Anthropic.Beta.BetaToolUnion[] = [DIAGRAM_TOOL, DRAW_TOOL, SPEED_TOOL, SHEET_TOOL, numbersTool(opts.admin), JOBS_TOOL, JOB_TOOL, STORE_FIND_TOOL];
  if (opts.admin) tools.push(STORE_CHANGE_TOOL);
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
        if (attachments.filter((a) => a.kind !== "sheet").length >= 3) return "Three drawings are already under this answer. Do not add more.";
        const id = String(i.diagram || "").trim();
        const store = storeDrawing(id);
        if (store) {
          const letters = new Set(store.legend.map((l) => l.letter));
          const beside: Record<string, string> = {};
          for (const [k, v] of Object.entries(values)) if (letters.has(k.toUpperCase()) && v != null) beside[k.toUpperCase()] = String(v);
          attachments.push({ kind: "store", id, values: beside });
          return `Shown under your answer: "${store.title}", with this legend beside it: ${store.legend.map((l) => `${l.letter} = ${l.label}`).join("; ")}. Refer to the letters; do not list the legend again.`;
        }
        const d = renderDiagram(id, values);
        if (!d) return "There is no drawing with that id. Use an id exactly as listed, or draw_diagram if nothing fits.";
        attachments.push({ kind: "diagram", diagram: d.id, values });
        return `Shown under your answer: "${d.title}". The person can see it with these notes, so do not repeat them:\n${d.notes.map((x, k) => `${k + 1}. ${x}`).join("\n")}`;
      }
      if (name === "draw_diagram") {
        if (attachments.filter((a) => a.kind !== "sheet").length >= 3) return "Three drawings are already under this answer. Do not add more.";
        const svg = cleanSvg(String(i.svg || ""));
        if (!svg) return "The drawing was not usable: it must be one complete <svg> element with a viewBox, under 90,000 characters. Fix it and call the tool again, or answer in words.";
        const legend = (Array.isArray(i.legend) ? i.legend : [])
          .slice(0, 20)
          .map((l) => ({ letter: String((l as Record<string, unknown>)?.letter ?? "").slice(0, 3), label: String((l as Record<string, unknown>)?.label ?? "").slice(0, 160) }))
          .filter((l) => l.letter && l.label);
        const notes = (Array.isArray(i.notes) ? i.notes : []).slice(0, 10).map((n) => String(n).slice(0, 300));
        attachments.push({ kind: "drawn", title: String(i.title || "Drawing").slice(0, 120), svg, legend, notes });
        return "Your drawing is shown under your answer with its legend and notes, marked as drawn by you. Do not repeat the legend in words.";
      }
      if (name === "critical_speed") {
        return JSON.stringify(criticalSpeed({ od: Number(i.od), wall: Number(i.wall), length: Number(i.length), rpm: i.rpm == null ? undefined : Number(i.rpm) }));
      }
      if (name === "store_part") {
        const sku = String(i.sku || "").trim();
        const r = sku ? await storeCall({ op: "get", sku }) : await storeCall({ op: "search", q: String(i.search || "") });
        return JSON.stringify(r.data);
      }
      if (name === "store_propose_change") {
        if (!opts.admin) return "Only the administrator can change the store.";
        if (attachments.filter((a) => a.kind === "change").length >= 5) return "Five changes are already waiting under this answer. Ask the administrator to confirm those first.";
        const set: StoreSet = {};
        if (typeof i.regular_price === "number") set.regular_price = i.regular_price;
        if (typeof i.stock === "number") set.stock = i.stock;
        if (i.measurements && typeof i.measurements === "object") {
          set.measurements = Object.fromEntries(Object.entries(i.measurements as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")]));
        }
        if (!Object.keys(set).length) return "Say what to change: regular_price, stock or measurements.";
        const r = await storeCall({ op: "update", sku: String(i.sku || "").trim(), set, dry: true });
        if (!r.ok) return JSON.stringify(r.data);
        const changes = (r.data.changes as StoreChange[]) || [];
        if (!changes.length) return "Nothing to change: the store already has these values.";
        attachments.push({ kind: "change", productId: Number(r.data.id), sku: String(r.data.sku), name: String(r.data.name), changes, set, state: "pending" });
        return `A card with this change is under your answer, waiting for the administrator to press Confirm. Nothing is written yet. Before and after: ${JSON.stringify(changes)}. Tell them in one line what the card will do; do not say it is done.`;
      }
      if (name === "job_details") {
        return JSON.stringify(await jobDetails(String(i.job || ""), { fullNames: opts.admin }));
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
