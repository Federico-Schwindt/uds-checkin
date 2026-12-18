import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { customers, entries, getDb, jobCheckins, statusHistory, users } from "@/db";
import { getSettings, setSettings, type AppSettings } from "@/lib/settings";
import { INTEGRATION_ACTOR } from "@/lib/integration";
import { notifyStatusChange, sendEmail, sendStaffMessage } from "@/lib/notify";
import { logActivity } from "@/lib/audit";
import { isShopOpen, normalizeWorkHours, shiftMinutesBetween, shiftSecondsBetween, DEFAULT_TIMEZONE } from "@/lib/work-hours";
import {
  CHECKIN_REASONS,
  formatDuration,
  reasonLabel,
  type ClockLevel,
  type JobClock,
} from "@/lib/job-clock-shared";

/**
 * The job clock (owner, 2026-12-18). It starts when a job is set to Ongoing and
 * counts posted shop hours only. After `thresholdMinutes` on the clock the
 * technician who took the job is asked why it is not done, picks a reason, and
 * the manager is told. On hold stops the clock; Completed ends it.
 */

export type ClockConfig = {
  enabled: boolean;
  thresholdMinutes: number;
  escalateMinutes: number;
  startAt: Date | null;
  timezone: string;
  workHours: ReturnType<typeof normalizeWorkHours>;
};

export function clockConfig(s: Partial<AppSettings>): ClockConfig {
  const n = (v: unknown, fallback: number, min: number) => {
    const x = Math.round(Number(v));
    return isNaN(x) || x < min ? fallback : x;
  };
  const start = s.jobClockStartAt ? new Date(s.jobClockStartAt) : null;
  return {
    enabled: s.jobClockEnabled === true,
    thresholdMinutes: n(s.jobClockThresholdMinutes, 150, 5),
    escalateMinutes: n(s.jobClockEscalateMinutes, 30, 1),
    startAt: start && !isNaN(start.getTime()) ? start : null,
    timezone: typeof s.timezone === "string" && s.timezone ? s.timezone : DEFAULT_TIMEZONE,
    workHours: normalizeWorkHours(s.workHours),
  };
}

type Checkin = typeof jobCheckins.$inferSelect;

function levelFor(shiftMinutes: number, threshold: number, pending: boolean): ClockLevel {
  if (pending || shiftMinutes >= threshold) return "over";
  return shiftMinutes >= threshold * 0.8 ? "warn" : "ok";
}

/**
 * Every running clock right now. With `userId`, only that technician's.
 * Jobs with no recorded move to Ongoing (old imports), and jobs set to Ongoing
 * before the clock was switched on, have no clock.
 */
export async function getJobClocks(
  now: Date,
  cfg: ClockConfig,
  opts: { userId?: number } = {}
): Promise<JobClock[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: entries.id,
      jobNumber: entries.jobNumber,
      vehicleYear: entries.vehicleYear,
      vehicleMake: entries.vehicleMake,
      vehicleModel: entries.vehicleModel,
      createdByName: entries.createdByName,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(entries)
    .leftJoin(customers, eq(entries.customerId, customers.id))
    .where(and(eq(entries.jobStatus, "Ongoing"), isNull(entries.deletedAt)));
  if (!rows.length) return [];

  const ids = rows.map((r) => r.id);
  const [history, checkins, staff] = await Promise.all([
    db.select().from(statusHistory).where(inArray(statusHistory.entryId, ids)).orderBy(asc(statusHistory.createdAt), asc(statusHistory.id)),
    db.select().from(jobCheckins).where(inArray(jobCheckins.entryId, ids)).orderBy(asc(jobCheckins.round)),
    db.select({ id: users.id, name: users.name }).from(users),
  ]);
  const byName = new Map(staff.map((u) => [u.name.trim().toLowerCase(), u]));
  const byId = new Map(staff.map((u) => [u.id, u]));

  const out: JobClock[] = [];
  for (const r of rows) {
    const h = history.filter((x) => x.entryId === r.id);
    let seconds = 0;
    let lastStart: (typeof h)[number] | null = null;
    for (let i = 0; i < h.length; i++) {
      if (h[i].toStatus !== "Ongoing") continue;
      const end = h[i + 1] ? new Date(h[i + 1].createdAt) : now;
      seconds += shiftSecondsBetween(new Date(h[i].createdAt), end, cfg.workHours, cfg.timezone);
      lastStart = h[i];
    }
    if (!lastStart) continue;
    const total = Math.floor(seconds / 60);
    const startedAt = new Date(lastStart.createdAt);
    if (cfg.startAt && startedAt < cfg.startAt) continue;

    const owner =
      (lastStart.changedByUserId != null ? byId.get(lastStart.changedByUserId) : undefined) ||
      byName.get((lastStart.changedBy || "").trim().toLowerCase());
    if (opts.userId != null && owner?.id !== opts.userId) continue;

    const mine = checkins.filter((c) => c.entryId === r.id);
    const pending = mine.find((c) => !c.answeredAt && !c.closedAt) || null;
    const last = mine[mine.length - 1] as Checkin | undefined;
    const answered = [...mine].reverse().find((c) => c.answeredAt);
    // After an answer the next question comes a full limit of shop time later.
    const sinceLast = answered?.answeredAt
      ? shiftMinutesBetween(
          new Date(Math.max(new Date(answered.answeredAt).getTime(), startedAt.getTime())),
          now,
          cfg.workHours,
          cfg.timezone
        )
      : total;
    const minutesToCheckin = pending ? 0 : Math.max(0, cfg.thresholdMinutes - sinceLast);

    out.push({
      entryId: r.id,
      jobNumber: r.jobNumber || String(r.id),
      customer: [r.firstName, r.lastName].filter(Boolean).join(" "),
      vehicle: [r.vehicleYear, r.vehicleMake, r.vehicleModel].filter(Boolean).join(" "),
      online: r.createdByName === INTEGRATION_ACTOR,
      userId: owner?.id ?? null,
      userName: owner?.name || lastStart.changedBy || "",
      startedAt: startedAt.toISOString(),
      shiftMinutes: total,
      shiftSeconds: seconds,
      thresholdMinutes: cfg.thresholdMinutes,
      minutesToCheckin,
      level: levelFor(answered ? sinceLast : total, cfg.thresholdMinutes, !!pending),
      pending: pending ? { id: pending.id, round: pending.round, askedAt: new Date(pending.askedAt).toISOString() } : null,
      lastReason: last?.reason || "",
    });
  }
  return out.sort((a, b) => b.shiftMinutes - a.shiftMinutes);
}

function firstName(name: string): string {
  return (name || "").trim().split(/\s+/)[0] || "Hi";
}

async function tellManager(s: AppSettings, text: string, entryId: number, vars: Record<string, string>) {
  if (s.jobClockNotifyPhone) {
    await sendStaffMessage({
      to: s.jobClockNotifyPhone,
      body: text,
      contentSid: s.whatsappManagerTemplateSid || undefined,
      contentVariables: vars,
      entryId,
      templateKey: "job_clock_manager",
      settings: s,
    });
  }
  if (s.jobClockNotifyEmail && s.emailEnabled) {
    await sendEmail({
      to: s.jobClockNotifyEmail,
      subject: `Job clock: ${vars["1"] || "update"}`,
      body: text,
      entryId,
      templateKey: "job_clock_manager",
      settings: s,
    });
  }
}

export type TickResult = { ran: boolean; asked: number; escalated: number; closed: number };

/**
 * One pass of the clock: ask whoever is over the limit, tell the manager about
 * questions nobody answered, and close questions on jobs that left Ongoing.
 * Safe to call as often as you like — a unique index stops a double ask.
 */
export async function tickJobClock(now: Date = new Date()): Promise<TickResult> {
  const s = await getSettings();
  const cfg = clockConfig(s);
  const result: TickResult = { ran: false, asked: 0, escalated: 0, closed: 0 };
  if (!cfg.enabled) return result;
  result.ran = true;
  const db = await getDb();

  // A question on a job that is no longer Ongoing has nothing left to ask.
  const stale = await db
    .select({ id: jobCheckins.id })
    .from(jobCheckins)
    .innerJoin(entries, eq(jobCheckins.entryId, entries.id))
    .where(and(isNull(jobCheckins.answeredAt), isNull(jobCheckins.closedAt), ne(entries.jobStatus, "Ongoing")));
  if (stale.length) {
    await db.update(jobCheckins).set({ closedAt: now }).where(inArray(jobCheckins.id, stale.map((x) => x.id)));
    result.closed = stale.length;
  }

  // Nobody is messaged outside posted hours.
  if (!isShopOpen(now, cfg.workHours, cfg.timezone)) return result;

  const clocks = await getJobClocks(now, cfg);
  const staff = await db.select().from(users);

  for (const c of clocks) {
    if (c.userId == null) continue;
    const tech = staff.find((u) => u.id === c.userId);
    if (!tech || !tech.active) continue;

    if (c.pending) {
      const [row] = await db.select().from(jobCheckins).where(eq(jobCheckins.id, c.pending.id));
      if (!row || row.escalatedAt) continue;
      const waited = shiftMinutesBetween(new Date(row.askedAt), now, cfg.workHours, cfg.timezone);
      if (waited < cfg.escalateMinutes) continue;
      await db.update(jobCheckins).set({ escalatedAt: now }).where(eq(jobCheckins.id, row.id));
      const text = `${tech.name} has not answered about order #${c.jobNumber}. It has been Ongoing for ${formatDuration(c.shiftMinutes)} and the question went out ${formatDuration(waited)} ago.`;
      await tellManager(s, text, c.entryId, {
        "1": tech.name,
        "2": c.jobNumber,
        "3": formatDuration(c.shiftMinutes),
        "4": "No answer yet",
      });
      result.escalated++;
      continue;
    }

    if (c.minutesToCheckin > 0) continue;
    const existing = await db.select({ round: jobCheckins.round }).from(jobCheckins).where(eq(jobCheckins.entryId, c.entryId));
    const round = existing.reduce((m, x) => Math.max(m, x.round), 0) + 1;
    let created: Checkin | undefined;
    try {
      [created] = await db
        .insert(jobCheckins)
        .values({ entryId: c.entryId, userId: tech.id, userName: tech.name, round, shiftMinutes: c.shiftMinutes, askedAt: now })
        .returning();
    } catch {
      continue; // another pass asked first
    }
    if (!created) continue;
    const took = formatDuration(c.shiftMinutes);
    const body = `${firstName(tech.name)}, what's the status of order #${c.jobNumber}? You took it ${took} ago and it is still Ongoing. Open the workstation to answer.`;
    const sent = await sendStaffMessage({
      to: tech.phone,
      body,
      contentSid: s.whatsappCheckinTemplateSid || undefined,
      contentVariables: { "1": firstName(tech.name), "2": c.jobNumber, "3": took },
      entryId: c.entryId,
      templateKey: "job_clock_checkin",
      settings: s,
    });
    await db.update(jobCheckins).set({ notifyChannel: sent.channel, notifyOk: sent.ok }).where(eq(jobCheckins.id, created.id));
    result.asked++;
  }
  return result;
}

/** Runs a pass at most once a minute, from whatever screen happens to be open. */
export async function maybeTickJobClock(now: Date = new Date()): Promise<void> {
  // The same polling screens carry the owner's reports; loaded lazily because reports read the clocks.
  import("@/lib/reports").then((m) => m.maybeSendReports(now)).catch((err) => console.error("reports check failed", err));
  const s = await getSettings();
  if (s.jobClockEnabled !== true) return;
  const last = s.jobClockLastTickAt ? new Date(s.jobClockLastTickAt).getTime() : 0;
  if (now.getTime() - last < 55_000) return;
  await setSettings({ jobClockLastTickAt: now.toISOString() });
  try {
    await tickJobClock(now);
  } catch (err) {
    console.error("job clock tick failed", err);
  }
}

export type AnswerInput = { reason: string; note?: string; hold?: boolean };

/** Records a technician's answer, moves the job to On hold if they chose to, and tells the manager. */
export async function answerCheckin(
  checkinId: number,
  who: { uid: number; name: string; role: string },
  input: AnswerInput,
  now: Date = new Date()
): Promise<{ ok: true; movedOnHold: boolean } | { ok: false; error: string; status: number }> {
  const db = await getDb();
  const [row] = await db.select().from(jobCheckins).where(eq(jobCheckins.id, checkinId));
  if (!row) return { ok: false, error: "That question no longer exists", status: 404 };
  if (row.userId !== who.uid && who.role !== "admin") return { ok: false, error: "That question is for someone else", status: 403 };
  if (row.answeredAt) return { ok: false, error: "Already answered", status: 409 };

  const reason = CHECKIN_REASONS.find((r) => r.key === input.reason);
  if (!reason) return { ok: false, error: "Pick a reason", status: 400 };
  const note = String(input.note || "").trim().slice(0, 500);
  if (reason.needsNote && !note) return { ok: false, error: "Add a short note", status: 400 };

  const [entry] = await db.select().from(entries).where(eq(entries.id, row.entryId));
  const moveOnHold = !!reason.hold && input.hold === true && entry?.jobStatus === "Ongoing";

  await db
    .update(jobCheckins)
    .set({ answeredAt: now, reason: reason.key, note, movedOnHold: moveOnHold })
    .where(eq(jobCheckins.id, row.id));

  const actor = `${who.name} (${who.role})`;
  await logActivity({
    action: "jobclock.answer",
    entity: "entry",
    entityId: row.entryId,
    summary: `${who.name} answered the job clock on entry #${row.entryId}: ${reason.label}${note ? ` — ${note}` : ""}`,
    details: { round: row.round, shiftMinutes: row.shiftMinutes, reason: reason.key, note, movedOnHold: moveOnHold },
    actor,
  });

  if (moveOnHold && entry) {
    const holdReason = note ? `${reason.label}: ${note}` : reason.label;
    await db.update(entries).set({ jobStatus: "On hold", onHoldReason: holdReason, updatedAt: now }).where(eq(entries.id, entry.id));
    await db.insert(statusHistory).values({
      entryId: entry.id,
      fromStatus: entry.jobStatus,
      toStatus: "On hold",
      note: `Job clock: ${holdReason}`,
      changedBy: who.name,
      changedByUserId: who.uid,
    });
    try {
      await notifyStatusChange(entry.id, "On hold");
    } catch (err) {
      console.error("notify failed", err);
    }
    await logActivity({
      action: "status.change",
      entity: "entry",
      entityId: entry.id,
      summary: `Entry #${entry.id} status: ${entry.jobStatus} → On hold`,
      details: { from: entry.jobStatus, to: "On hold", by: who.name, via: "job clock" },
      actor,
    });
  }

  const s = await getSettings();
  const job = entry?.jobNumber || String(row.entryId);
  const took = formatDuration(row.shiftMinutes);
  const what = `${reason.label}${note ? ` (${note})` : ""}${moveOnHold ? " → moved to On hold" : ""}`;
  try {
    await tellManager(s, `${row.userName} · order #${job} · ${took} on the clock · ${what}`, row.entryId, {
      "1": row.userName,
      "2": job,
      "3": took,
      "4": what,
    });
  } catch (err) {
    console.error("manager notify failed", err);
  }
  return { ok: true, movedOnHold: moveOnHold };
}

/** The questions asked lately, newest first, for the manager's floor view. */
export async function recentCheckins(limit = 40) {
  const db = await getDb();
  const rows = await db
    .select({
      c: jobCheckins,
      jobNumber: entries.jobNumber,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(jobCheckins)
    .innerJoin(entries, eq(jobCheckins.entryId, entries.id))
    .leftJoin(customers, eq(entries.customerId, customers.id))
    .orderBy(asc(jobCheckins.answeredAt))
    .limit(500);
  return rows
    .sort((a, b) => new Date(b.c.askedAt).getTime() - new Date(a.c.askedAt).getTime())
    .slice(0, limit)
    .map((r) => ({
      id: r.c.id,
      entryId: r.c.entryId,
      jobNumber: r.jobNumber || String(r.c.entryId),
      customer: [r.firstName, r.lastName].filter(Boolean).join(" "),
      userName: r.c.userName,
      round: r.c.round,
      shiftMinutes: r.c.shiftMinutes,
      askedAt: new Date(r.c.askedAt).toISOString(),
      answeredAt: r.c.answeredAt ? new Date(r.c.answeredAt).toISOString() : null,
      reason: r.c.reason,
      reasonLabel: r.c.reason ? reasonLabel(r.c.reason) : "",
      note: r.c.note,
      movedOnHold: r.c.movedOnHold,
      escalated: !!r.c.escalatedAt,
      closed: !!r.c.closedAt,
      notifyChannel: r.c.notifyChannel,
      notifyOk: r.c.notifyOk,
    }));
}
