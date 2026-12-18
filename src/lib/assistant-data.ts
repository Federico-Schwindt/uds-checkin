import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { customers, entries, getDb, statusHistory } from "@/db";
import { getSettings } from "@/lib/settings";
import { clockConfig, getJobClocks } from "@/lib/job-clock";
import { bonusConfig, getBonusRange, listReturns } from "@/lib/bonus";
import { addDays, shiftSecondsBetween, shopDayStart, shopTime } from "@/lib/work-hours";

/**
 * What the assistant may read from the shop's own records. Everything here is
 * read-only and comes straight from the same tables the screens use, so a
 * number it quotes is a number the admin can find on a screen.
 */

const KEY = /^\d{4}-\d{2}-\d{2}$/;

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
const avg = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

/**
 * Builds completed between two shop days (both included), who built them and
 * how long each sat in Ongoing, counted in shop hours only. With `userId`,
 * only that technician's builds.
 */
export async function shopNumbers(fromKey: string, toKey: string, opts: { userId?: number; money: boolean }) {
  const s = await getSettings();
  const cfg = clockConfig(s);
  const today = shopTime(new Date(), cfg.timezone).dateKey;
  const from = KEY.test(fromKey) ? fromKey : today;
  let to = KEY.test(toKey) ? toKey : today;
  if (to < from) to = from;
  // A year is plenty, and keeps one question from reading the whole history.
  if (addDays(from, 370) < to) to = addDays(from, 370);

  const range = await getBonusRange(from, addDays(to, 1), { userId: opts.userId });
  const builds = range.rows.flatMap((r) => r.builds.map((b) => ({ ...b, technician: r.name })));
  const ids = builds.map((b) => b.entryId);
  const db = await getDb();
  const history = ids.length
    ? await db.select().from(statusHistory).where(inArray(statusHistory.entryId, ids)).orderBy(asc(statusHistory.createdAt), asc(statusHistory.id))
    : [];

  const minutesOf = new Map<number, number>();
  for (const b of builds) {
    const done = new Date(b.completedAt).getTime();
    const h = history.filter((x) => x.entryId === b.entryId && new Date(x.createdAt).getTime() <= done);
    let seconds = 0;
    for (let i = 0; i < h.length - 1; i++) {
      if (h[i].toStatus !== "Ongoing") continue;
      seconds += shiftSecondsBetween(new Date(h[i].createdAt), new Date(h[i + 1].createdAt), cfg.workHours, cfg.timezone);
    }
    if (seconds > 0) minutesOf.set(b.entryId, Math.round(seconds / 60));
  }
  const timed = builds.filter((b) => minutesOf.has(b.entryId)).map((b) => minutesOf.get(b.entryId) as number);

  const start = shopDayStart(from, cfg.timezone).getTime();
  const end = shopDayStart(addDays(to, 1), cfg.timezone).getTime();
  const returns = opts.userId == null ? (await listReturns(500)).filter((r) => { const t = new Date(r.recordedAt).getTime(); return t >= start && t < end; }) : [];

  const [clocks, statuses] = await Promise.all([
    getJobClocks(new Date(), { ...cfg, startAt: null }, opts.userId != null ? { userId: opts.userId } : {}),
    opts.userId == null
      ? db.select({ status: entries.jobStatus, n: sql<number>`count(*)::int` }).from(entries).where(isNull(entries.deletedAt)).groupBy(entries.jobStatus)
      : Promise.resolve([]),
  ]);

  return {
    period: { from, to, today },
    scope: opts.userId != null ? "this technician's own builds only" : "the whole shop",
    builds_completed: builds.length,
    online_orders: builds.filter((b) => b.online).length,
    shop_jobs: builds.filter((b) => !b.online).length,
    builds_with_a_recorded_time: timed.length,
    average_shop_minutes_per_build: avg(timed),
    median_shop_minutes_per_build: median(timed),
    how_time_is_counted:
      "Shop minutes a job spent in Ongoing before it was completed, counting open hours only. A build that was never set to Ongoing has no recorded time and is left out of the average.",
    job_limit_minutes: cfg.thresholdMinutes,
    by_technician: range.rows.map((r) => {
      const mine = r.builds.filter((b) => minutesOf.has(b.entryId)).map((b) => minutesOf.get(b.entryId) as number);
      return {
        technician: r.name,
        builds: r.builds.length,
        online_orders: r.online,
        shop_jobs: r.shop,
        average_shop_minutes: avg(mine),
        builds_over_the_limit: mine.filter((m) => m > cfg.thresholdMinutes).length,
        ...(opts.money ? { bonus_dollars: r.amount, bonus_lost_to_returns: r.voided } : {}),
      };
    }),
    ...(opts.money ? { bonus_total_dollars: range.total, bonus_per_online_build: bonusConfig(s).amount } : {}),
    builds: builds.slice(0, 120).map((b) => ({
      job: `#${b.jobNumber}`,
      vehicle: b.vehicle,
      technician: b.technician,
      type: b.online ? "online order" : "shop job",
      completed: shopTime(new Date(b.completedAt), cfg.timezone).dateKey,
      shop_minutes: minutesOf.get(b.entryId) ?? null,
      returned: b.returned ? b.returned.label : "",
    })),
    builds_listed: Math.min(120, builds.length),
    ...(opts.userId == null
      ? {
          returns_recorded_in_period: returns.map((r) => ({ job: `#${r.jobNumber}`, cause: r.label, technician_fault: r.techFault })),
          jobs_by_status_right_now: Object.fromEntries(statuses.map((x) => [x.status || "New", x.n])),
        }
      : {}),
    on_the_bench_right_now: clocks.map((c) => ({
      job: `#${c.jobNumber}`,
      vehicle: c.vehicle,
      technician: c.userName,
      shop_minutes_so_far: c.shiftMinutes,
      over_the_limit: c.level === "over",
    })),
  };
}

const STATUSES = ["New", "Confirmed", "Ongoing", "On hold", "Completed"];

/** Jobs by number, customer or vehicle, newest first. */
export async function findJobs(opts: { query?: string; status?: string; limit?: number; fullNames: boolean }) {
  const db = await getDb();
  const s = await getSettings();
  const tz = clockConfig(s).timezone;
  const q = (opts.query || "").trim().replace(/^#/, "").slice(0, 60);
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const where = [isNull(entries.deletedAt)];
  if (opts.status && STATUSES.includes(opts.status)) where.push(eq(entries.jobStatus, opts.status));
  if (q) {
    const match = or(
      ilike(entries.jobNumber, like),
      ilike(entries.vehicleMake, like),
      ilike(entries.vehicleModel, like),
      ilike(customers.firstName, like),
      ilike(customers.lastName, like),
      ilike(sql`${entries.vehicleYear} || ' ' || ${entries.vehicleMake} || ' ' || ${entries.vehicleModel}`, like),
      ilike(sql`${customers.firstName} || ' ' || ${customers.lastName}`, like)
    );
    if (match) where.push(match);
  }
  const limit = Math.max(1, Math.min(40, Math.round(opts.limit || 15)));
  const rows = await db
    .select({
      id: entries.id,
      jobNumber: entries.jobNumber,
      status: entries.jobStatus,
      reason: entries.onHoldReason,
      year: entries.vehicleYear,
      make: entries.vehicleMake,
      model: entries.vehicleModel,
      createdAt: entries.createdAt,
      updatedAt: entries.updatedAt,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(entries)
    .leftJoin(customers, eq(entries.customerId, customers.id))
    .where(and(...where))
    .orderBy(desc(entries.createdAt))
    .limit(limit);
  return {
    found: rows.length,
    more_may_exist: rows.length === limit,
    jobs: rows.map((r) => ({
      job: `#${r.jobNumber || r.id}`,
      status: r.status || "New",
      on_hold_reason: r.status === "On hold" ? r.reason || "" : "",
      customer: opts.fullNames ? [r.firstName, r.lastName].filter(Boolean).join(" ") : [r.firstName, (r.lastName || "").slice(0, 1)].filter(Boolean).join(" "),
      vehicle: [r.year, r.make, r.model].filter(Boolean).join(" "),
      came_in: shopTime(new Date(r.createdAt), tz).dateKey,
      last_change: shopTime(new Date(r.updatedAt), tz).dateKey,
    })),
  };
}
