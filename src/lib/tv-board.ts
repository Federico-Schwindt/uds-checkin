import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { announcements, customers, entries, getDb, statusHistory, users } from "@/db";
import { getSettings, setSettings } from "@/lib/settings";
import { INTEGRATION_ACTOR } from "@/lib/integration";
import { clockConfig, getJobClocks, maybeTickJobClock } from "@/lib/job-clock";
import { addDays, isShopOpen, shopDayStart, shopTime } from "@/lib/work-hours";
import type { JobClock } from "@/lib/job-clock-shared";

/**
 * What the shop TV shows. The screen hangs on a wall where customers can see
 * it, so a customer is a first name and an initial, and nothing about money.
 */

/** The key that opens the board without a sign-in; made the first time it is asked for. */
export async function getTvKey(): Promise<string> {
  const s = await getSettings();
  if (typeof s.tvKey === "string" && s.tvKey.length >= 16) return s.tvKey;
  const key = randomBytes(18).toString("base64url");
  await setSettings({ tvKey: key });
  return key;
}

export async function isTvKey(candidate: string | null | undefined): Promise<boolean> {
  if (!candidate) return false;
  const s = await getSettings();
  const key = typeof s.tvKey === "string" ? s.tvKey : "";
  if (key.length < 16) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

function publicName(first?: string | null, last?: string | null): string {
  const f = (first || "").trim();
  const l = (last || "").trim();
  if (!f && !l) return "Customer";
  return l ? `${f} ${l[0].toUpperCase()}.`.trim() : f;
}

function vehicleOf(r: { vehicleYear: string | null; vehicleMake: string | null; vehicleModel: string | null }): string {
  return [r.vehicleYear, r.vehicleMake, r.vehicleModel].filter(Boolean).join(" ");
}

export type TvJob = { id: number; job: string; customer: string; vehicle: string; online: boolean; note: string; at: string };
export type TvBoard = {
  now: string;
  timezone: string;
  shopOpen: boolean;
  clockOn: boolean;
  thresholdMinutes: number;
  businessName: string;
  clocks: Array<Omit<JobClock, "customer"> & { customer: string }>;
  /** Technicians with nothing on the clock. */
  free: string[];
  onHold: TvJob[];
  queue: TvJob[];
  queueTotal: number;
  doneToday: Array<TvJob & { by: string }>;
  week: Array<{ name: string; done: number }>;
  notices: Array<{ title: string; body: string; kind: string }>;
};

const ENTRY_COLS = {
  id: entries.id,
  jobNumber: entries.jobNumber,
  vehicleYear: entries.vehicleYear,
  vehicleMake: entries.vehicleMake,
  vehicleModel: entries.vehicleModel,
  createdByName: entries.createdByName,
  onHoldReason: entries.onHoldReason,
  createdAt: entries.createdAt,
  updatedAt: entries.updatedAt,
  firstName: customers.firstName,
  lastName: customers.lastName,
};

export async function getTvBoard(now: Date = new Date()): Promise<TvBoard> {
  // A TV that is always on is also what keeps the job clock asking on time.
  await maybeTickJobClock(now);
  const s = await getSettings();
  const cfg = clockConfig(s);
  const db = await getDb();

  const { dateKey, weekday } = shopTime(now, cfg.timezone);
  const dayStart = shopDayStart(dateKey, cfg.timezone);
  // Monday of this week, shop time.
  const weekStart = shopDayStart(addDays(dateKey, -((weekday + 6) % 7)), cfg.timezone);

  const toJob = (r: {
    id: number;
    jobNumber: string | null;
    vehicleYear: string | null;
    vehicleMake: string | null;
    vehicleModel: string | null;
    createdByName: string | null;
    firstName: string | null;
    lastName: string | null;
  }, note: string, at: Date | string | null): TvJob => ({
    id: r.id,
    job: r.jobNumber || String(r.id),
    customer: publicName(r.firstName, r.lastName),
    vehicle: vehicleOf(r),
    online: r.createdByName === INTEGRATION_ACTOR,
    note,
    at: at ? new Date(at).toISOString() : "",
  });

  const base = () => db.select(ENTRY_COLS).from(entries).leftJoin(customers, eq(entries.customerId, customers.id));

  const [clocks, hold, queue, queueAll, done, staff, notes] = await Promise.all([
    getJobClocks(now, { ...cfg, startAt: cfg.enabled ? cfg.startAt : null }),
    base().where(and(eq(entries.jobStatus, "On hold"), isNull(entries.deletedAt))).orderBy(desc(entries.updatedAt)).limit(6),
    base()
      .where(and(inArray(entries.jobStatus, ["New", "Confirmed"]), isNull(entries.deletedAt), ...(cfg.startAt ? [gte(entries.createdAt, cfg.startAt)] : [])))
      .orderBy(entries.createdAt)
      .limit(6),
    db
      .select({ id: entries.id })
      .from(entries)
      .where(and(inArray(entries.jobStatus, ["New", "Confirmed"]), isNull(entries.deletedAt), ...(cfg.startAt ? [gte(entries.createdAt, cfg.startAt)] : []))),
    db
      .select({ ...ENTRY_COLS, by: statusHistory.changedBy, doneAt: statusHistory.createdAt })
      .from(statusHistory)
      .innerJoin(entries, eq(statusHistory.entryId, entries.id))
      .leftJoin(customers, eq(entries.customerId, customers.id))
      .where(and(eq(statusHistory.toStatus, "Completed"), gte(statusHistory.createdAt, weekStart), eq(entries.jobStatus, "Completed"), isNull(entries.deletedAt)))
      .orderBy(desc(statusHistory.createdAt)),
    db.select({ id: users.id, name: users.name, role: users.role, active: users.active }).from(users),
    db
      .select()
      .from(announcements)
      .where(or(isNull(announcements.expiresAt), gte(announcements.expiresAt, now)))
      .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
      .limit(3),
  ]);

  // One completion per job, the latest.
  const seen = new Set<number>();
  const doneUnique = done.filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)));
  const week = new Map<string, number>();
  for (const d of doneUnique) {
    const name = (d.by || "").trim();
    if (name) week.set(name, (week.get(name) || 0) + 1);
  }

  const busy = new Set(clocks.map((c) => c.userId));
  return {
    now: now.toISOString(),
    timezone: cfg.timezone,
    shopOpen: isShopOpen(now, cfg.workHours, cfg.timezone),
    clockOn: cfg.enabled,
    thresholdMinutes: cfg.thresholdMinutes,
    businessName: s.businessName || "Universal Driveshafts",
    clocks: clocks.map((c) => {
      const [first, ...rest] = c.customer.split(" ");
      return { ...c, customer: publicName(first, rest.join(" ")) };
    }),
    free: staff.filter((u) => u.role === "tech" && u.active && !busy.has(u.id)).map((u) => u.name),
    onHold: hold.map((r) => toJob(r, r.onHoldReason || "", r.updatedAt)),
    queue: queue.map((r) => toJob(r, "", r.createdAt)),
    queueTotal: queueAll.length,
    doneToday: doneUnique
      .filter((d) => new Date(d.doneAt) >= dayStart)
      .slice(0, 8)
      .map((d) => ({ ...toJob(d, "", d.doneAt), by: d.by || "" })),
    week: [...week.entries()].map(([name, n]) => ({ name, done: n })).sort((a, b) => b.done - a.done).slice(0, 5),
    notices: notes.map((n) => ({ title: n.title, body: n.body, kind: n.kind })),
  };
}
