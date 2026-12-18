import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { entries, getDb, jobCheckins, shopReports } from "@/db";
import { getSettings, setSettings, type AppSettings } from "@/lib/settings";
import { sendEmail, sendStaffMessage } from "@/lib/notify";
import { clockConfig, getJobClocks } from "@/lib/job-clock";
import { formatDuration, reasonLabel } from "@/lib/job-clock-shared";
import { getBonusRange, listReturns, weekStartKey } from "@/lib/bonus";
import { assistantConfig, ASSISTANT_MODEL } from "@/lib/assistant";
import { addDays, formatDateKey, parseHhMm, scheduleForDay, shopDayStart, shopTime, weekdayOf } from "@/lib/work-hours";

/**
 * What the owner gets without asking: a short message when the shop opens and
 * when it closes, and a written report every Monday.
 */

export type ReportKind = "open" | "close" | "weekly";
export type BuiltReport = { kind: ReportKind; periodKey: string; title: string; text: string; data: Record<string, unknown> };

const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;

async function shopSnapshot(now: Date, s: AppSettings) {
  const cfg = clockConfig(s);
  const db = await getDb();
  const { dateKey } = shopTime(now, cfg.timezone);
  const [clocks, hold, queue, today, asked] = await Promise.all([
    getJobClocks(now, { ...cfg, startAt: cfg.enabled ? cfg.startAt : null }),
    db
      .select({ jobNumber: entries.jobNumber, id: entries.id, reason: entries.onHoldReason })
      .from(entries)
      .where(and(eq(entries.jobStatus, "On hold"), isNull(entries.deletedAt), ...(cfg.startAt ? [gte(entries.updatedAt, cfg.startAt)] : []))),
    db
      .select({ id: entries.id })
      .from(entries)
      .where(and(inArray(entries.jobStatus, ["New", "Confirmed"]), isNull(entries.deletedAt), ...(cfg.startAt ? [gte(entries.createdAt, cfg.startAt)] : []))),
    getBonusRange(dateKey, addDays(dateKey, 1)),
    db
      .select()
      .from(jobCheckins)
      .where(gte(jobCheckins.askedAt, shopDayStart(dateKey, cfg.timezone)))
      .orderBy(desc(jobCheckins.askedAt)),
  ]);
  return { cfg, dateKey, clocks, hold, queue: queue.length, today, asked };
}

export async function buildDaily(kind: "open" | "close", now: Date = new Date()): Promise<BuiltReport> {
  const s = await getSettings();
  const snap = await shopSnapshot(now, s);
  const day = formatDateKey(snap.dateKey, { weekday: "long", month: "short", day: "numeric" });
  const lines: string[] = [];
  const over = snap.clocks.filter((c) => c.level === "over");

  if (kind === "open") {
    lines.push(`Good morning. ${s.businessName || "The shop"}, ${day}.`);
    lines.push(`${snap.clocks.length} on the bench, ${snap.hold.length} on hold, ${snap.queue} waiting to start.`);
    if (snap.clocks.length) {
      lines.push("Carried over from yesterday:");
      for (const c of snap.clocks.slice(0, 8)) lines.push(`• #${c.jobNumber} ${c.userName || "nobody"}: ${formatDuration(c.shiftMinutes)} on the clock${c.level === "over" ? " (over the limit)" : ""}`);
    }
    for (const h of snap.hold.slice(0, 6)) lines.push(`• On hold #${h.jobNumber || h.id}: ${h.reason || "no reason given"}`);
  } else {
    const online = snap.today.rows.reduce((n, r) => n + r.online, 0);
    const shop = snap.today.rows.reduce((n, r) => n + r.shop, 0);
    lines.push(`End of day, ${day}.`);
    lines.push(`Completed today: ${online + shop} (${online} online, ${shop} shop).`);
    for (const r of snap.today.rows) lines.push(`• ${r.name}: ${r.online + r.shop} built (${r.online} online)`);
    lines.push(`Still on the bench: ${snap.clocks.length}${over.length ? `, ${over.length} over the limit` : ""}. On hold: ${snap.hold.length}. Waiting to start: ${snap.queue}.`);
    for (const c of over.slice(0, 6)) lines.push(`• #${c.jobNumber} ${c.userName || "nobody"}: ${formatDuration(c.shiftMinutes)} on the clock`);
    const answered = snap.asked.filter((a) => a.answeredAt);
    const silent = snap.asked.filter((a) => !a.answeredAt);
    if (snap.asked.length) {
      lines.push(`Check-ins today: ${snap.asked.length} asked, ${answered.length} answered${silent.length ? `, ${silent.length} not answered` : ""}.`);
      for (const a of answered.slice(0, 6)) lines.push(`• ${a.userName}: ${reasonLabel(a.reason || "")}${a.note ? ` (${a.note})` : ""}`);
    }
  }
  return {
    kind,
    periodKey: snap.dateKey,
    title: kind === "open" ? `Morning brief, ${day}` : `End of day, ${day}`,
    text: lines.join("\n"),
    data: { bench: snap.clocks.length, over: over.length, hold: snap.hold.length, queue: snap.queue },
  };
}

/** The week before the one `now` falls in, Monday to Sunday. */
export async function buildWeekly(now: Date = new Date(), weekKey?: string): Promise<BuiltReport> {
  const s = await getSettings();
  const cfg = clockConfig(s);
  const today = shopTime(now, cfg.timezone).dateKey;
  const start = weekKey && /^\d{4}-\d{2}-\d{2}$/.test(weekKey) ? weekStartKey(weekKey) : addDays(weekStartKey(today), -7);
  const end = addDays(start, 7);
  const db = await getDb();
  const [ledger, before, returnsAll, asked] = await Promise.all([
    getBonusRange(start, end),
    getBonusRange(addDays(start, -7), start),
    listReturns(500),
    db
      .select()
      .from(jobCheckins)
      .where(and(gte(jobCheckins.askedAt, shopDayStart(start, cfg.timezone)), lt(jobCheckins.askedAt, shopDayStart(end, cfg.timezone)))),
  ]);
  const from = shopDayStart(start, cfg.timezone).getTime();
  const to = shopDayStart(end, cfg.timezone).getTime();
  const returns = returnsAll.filter((r) => {
    const t = new Date(r.recordedAt).getTime();
    return t >= from && t < to;
  });
  const reasons = new Map<string, number>();
  for (const a of asked) if (a.answeredAt) reasons.set(reasonLabel(a.reason || ""), (reasons.get(reasonLabel(a.reason || "")) || 0) + 1);
  const total = (w: typeof ledger) => w.rows.reduce((n, r) => n + r.online + r.shop, 0);
  const online = ledger.rows.reduce((n, r) => n + r.online, 0);

  const facts = {
    week: `${formatDateKey(start, { month: "short", day: "numeric" })} to ${formatDateKey(addDays(end, -1), { month: "short", day: "numeric", year: "numeric" })}`,
    builtTotal: total(ledger),
    builtOnline: online,
    builtShop: total(ledger) - online,
    builtWeekBefore: total(before),
    bonusTotal: ledger.total,
    bonusPerBuild: ledger.amountPerBuild,
    technicians: ledger.rows.map((r) => ({ name: r.name, online: r.online, shop: r.shop, bonus: r.amount, bonusTakenOutForReturns: r.voided })),
    checkins: {
      asked: asked.length,
      answered: asked.filter((a) => a.answeredAt).length,
      notAnswered: asked.filter((a) => !a.answeredAt).length,
      movedOnHold: asked.filter((a) => a.movedOnHold).length,
      reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count })),
    },
    returns: returns.map((r) => ({ job: r.jobNumber, builtBy: r.builder, cause: r.label, technicianError: r.techFault, note: r.note })),
  };

  const plain: string[] = [`Weekly report, ${facts.week}`, ""];
  plain.push(`Built: ${facts.builtTotal} (${facts.builtOnline} online, ${facts.builtShop} shop). Week before: ${facts.builtWeekBefore}.`);
  plain.push(`Build bonus: ${money(facts.bonusTotal)} at ${money(facts.bonusPerBuild)} per online order.`);
  for (const t of facts.technicians) plain.push(`• ${t.name}: ${t.online} online, ${t.shop} shop, bonus ${money(t.bonus)}${t.bonusTakenOutForReturns ? ` (${t.bonusTakenOutForReturns} taken out for a return)` : ""}`);
  plain.push("", `Check-ins: ${facts.checkins.asked} asked, ${facts.checkins.answered} answered, ${facts.checkins.notAnswered} not answered, ${facts.checkins.movedOnHold} moved to On hold.`);
  for (const r of facts.checkins.reasons) plain.push(`• ${r.reason}: ${r.count}`);
  plain.push("", `Returns recorded: ${facts.returns.length}.`);
  for (const r of facts.returns) plain.push(`• #${r.job}, built by ${r.builtBy}: ${r.cause}${r.note ? ` (${r.note})` : ""}`);

  // With a Claude key, the owner gets a written read of the week on top of the numbers.
  let summary = "";
  const ai = assistantConfig(s);
  if (ai.apiKey) {
    try {
      const client = new Anthropic({ apiKey: ai.apiKey, timeout: 120_000, maxRetries: 1 });
      const res = await client.messages.create({
        model: ASSISTANT_MODEL,
        max_tokens: 4000,
        output_config: { effort: "medium" },
        system:
          "You write the Monday report for the owner of a driveshaft shop. He reads it on his phone. From the week's figures you are given, write what he needs to know in plain words: how the week went against the week before, who built what, where time was lost and why (from the check-in reasons), any returns and who built them, and one or two things worth acting on this week. Under 180 words, short paragraphs, no headings, no bullet symbols, no praise or filler. Use only the figures given; if a figure is zero or there is too little data to say something, say so instead of reading meaning into it.",
        messages: [{ role: "user", content: `This week's figures as JSON:\n${JSON.stringify(facts)}` }],
      });
      if (res.stop_reason !== "refusal") summary = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    } catch (err) {
      console.error("weekly summary failed:", err instanceof Error ? err.message : err);
    }
  }

  return {
    kind: "weekly",
    periodKey: start,
    title: `Weekly report, ${facts.week}`,
    text: summary ? `${summary}\n\n— The numbers —\n${plain.slice(2).join("\n")}` : plain.join("\n"),
    data: facts,
  };
}

/** Sends a report to the owner's phone and inbox, and files it. */
export async function deliverReport(report: BuiltReport, opts: { send?: boolean } = {}): Promise<{ id: number; phone: string; email: string }> {
  const s = await getSettings();
  const db = await getDb();
  let phone = "not sent";
  let email = "not sent";
  if (opts.send !== false) {
    if (s.jobClockNotifyPhone) {
      // A phone message stays short; the full text is in the email and on the Reports screen.
      const body = report.kind === "weekly" ? `${report.title}\n\n${report.text.split("\n\n— The numbers —")[0].slice(0, 1200)}` : report.text.slice(0, 1400);
      const r = await sendStaffMessage({ to: s.jobClockNotifyPhone, body, templateKey: `report_${report.kind}`, settings: s });
      phone = r.ok ? r.channel : r.error || "failed";
    }
    if (s.jobClockNotifyEmail && s.emailEnabled) {
      const r = await sendEmail({ to: s.jobClockNotifyEmail, subject: report.title, body: report.text, templateKey: `report_${report.kind}`, settings: s });
      email = r.ok ? "sent" : r.error || "failed";
    }
  }
  const [row] = await db
    .insert(shopReports)
    .values({ kind: report.kind, periodKey: report.periodKey, title: report.title, body: report.text, data: report.data, delivery: `phone: ${phone}; email: ${email}` })
    .returning({ id: shopReports.id });
  return { id: row.id, phone, email };
}

let checking = false;

/**
 * Sends whatever is due. Called from the screens that poll (the TV board, the
 * clocks) and from the scheduler endpoint, so it must be cheap when nothing is due.
 */
export async function maybeSendReports(now: Date = new Date()): Promise<ReportKind[]> {
  if (checking) return [];
  checking = true;
  const sent: ReportKind[] = [];
  try {
    const s = await getSettings();
    if (s.reportsEnabled !== true) return sent;
    const cfg = clockConfig(s);
    const t = shopTime(now, cfg.timezone);
    const day = scheduleForDay(cfg.workHours, weekdayOf(t.dateKey));
    if (!day.open) return sent;
    const last = (s.reportsLastSent && typeof s.reportsLastSent === "object" ? s.reportsLastSent : {}) as Record<string, string>;
    const due: ReportKind[] = [];
    const open = parseHhMm(day.start) + 5;
    const close = parseHhMm(day.end) + 5;
    // Each has a two-hour window, so a quiet shop with no screen open at the minute still gets it.
    if (t.minutes >= open && t.minutes < open + 120 && last.open !== t.dateKey) due.push("open");
    if (t.minutes >= close && t.minutes < close + 120 && last.close !== t.dateKey) due.push("close");
    const week = weekStartKey(t.dateKey);
    if (t.dateKey === week && t.minutes >= open + 5 && last.weekly !== week) due.push("weekly");
    for (const kind of due) {
      // Marked before sending: a failure must not turn into a message every minute.
      last[kind] = kind === "weekly" ? week : t.dateKey;
      await setSettings({ reportsLastSent: { ...last } });
      try {
        await deliverReport(kind === "weekly" ? await buildWeekly(now) : await buildDaily(kind, now));
        sent.push(kind);
      } catch (err) {
        console.error(`report ${kind} failed`, err);
      }
    }
  } finally {
    checking = false;
  }
  return sent;
}

export async function recentReports(limit = 30) {
  const db = await getDb();
  return db.select().from(shopReports).orderBy(desc(shopReports.id)).limit(limit);
}
