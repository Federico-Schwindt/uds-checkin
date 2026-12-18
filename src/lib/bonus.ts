import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { buildReturns, buildPhotos, customers, entries, getDb, statusHistory, users } from "@/db";
import { getSettings, type AppSettings } from "@/lib/settings";
import { INTEGRATION_ACTOR } from "@/lib/integration";
import { addDays, shopDayStart, shopTime, DEFAULT_TIMEZONE } from "@/lib/work-hours";

/**
 * The build bonus (owner, 2026-12-17): a fixed amount for each online order a
 * technician builds, credited to whoever pressed Completed. Nothing is stored —
 * the ledger is read off the status history, so it can never drift from it.
 * A build that came back because of the technician's own error is taken out.
 */

export const RETURN_CAUSES: Array<{ key: string; label: string; techFault: boolean }> = [
  { key: "tech_error", label: "Technician error (build or measurement)", techFault: true },
  { key: "customer_info", label: "Wrong information from the customer", techFault: false },
  { key: "part_defect", label: "Defective part from the supplier", techFault: false },
  { key: "shipping", label: "Damaged in shipping", techFault: false },
  { key: "other", label: "Other", techFault: false },
];

export function causeLabel(key: string): string {
  return RETURN_CAUSES.find((c) => c.key === key)?.label || key;
}

export type BonusConfig = { amount: number; visibleToTechs: boolean; startKey: string; timezone: string; photosMin: number };

export function bonusConfig(s: Partial<AppSettings>): BonusConfig {
  const amount = Number(s.bonusPerOnlineBuild);
  return {
    amount: isNaN(amount) || amount < 0 ? 5 : amount,
    visibleToTechs: s.bonusVisibleToTechs === true,
    photosMin: Number.isFinite(Number(s.bonusPhotosMin)) && s.bonusPhotosMin != null ? Math.max(0, Math.min(12, Math.round(Number(s.bonusPhotosMin)))) : 2,
    startKey: /^\d{4}-\d{2}-\d{2}$/.test(String(s.bonusStartDate || "")) ? String(s.bonusStartDate) : "",
    timezone: typeof s.timezone === "string" && s.timezone ? s.timezone : DEFAULT_TIMEZONE,
  };
}

/** Monday of the week a day falls in. */
export function weekStartKey(dateKey: string): string {
  const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  return addDays(dateKey, -((weekday + 6) % 7));
}

export type BonusBuild = {
  entryId: number;
  jobNumber: string;
  customer: string;
  vehicle: string;
  online: boolean;
  completedAt: string;
  /** Set when the build came back; `techFault` is what takes the bonus away. */
  returned: { cause: string; label: string; note: string; techFault: boolean } | null;
  /** Photos of the finished build on the job, and whether the bonus is waiting for more. */
  photos: number;
  photosMissing: boolean;
  amount: number;
};

export type BonusRow = {
  userId: number | null;
  name: string;
  online: number;
  shop: number;
  voided: number;
  /** Online builds with no bonus yet because the photos of the finished build are missing. */
  noPhotos: number;
  amount: number;
  builds: BonusBuild[];
};

export type BonusWeek = {
  from: string;
  to: string;
  amountPerBuild: number;
  startKey: string;
  rows: BonusRow[];
  total: number;
};

/**
 * The ledger for the week starting `fromKey` (a Monday), or any range given.
 * A job counts once, for its latest move to Completed, and only while it is
 * still Completed — reopen it and it leaves the ledger until it is finished again.
 */
export async function getBonusRange(fromKey: string, toKeyExclusive: string, opts: { userId?: number } = {}): Promise<BonusWeek> {
  const s = await getSettings();
  const cfg = bonusConfig(s);
  const db = await getDb();
  const from = shopDayStart(fromKey, cfg.timezone);
  const to = shopDayStart(toKeyExclusive, cfg.timezone);
  const countFrom = cfg.startKey ? shopDayStart(cfg.startKey, cfg.timezone) : null;

  const rows = await db
    .select({
      entryId: entries.id,
      jobNumber: entries.jobNumber,
      vehicleYear: entries.vehicleYear,
      vehicleMake: entries.vehicleMake,
      vehicleModel: entries.vehicleModel,
      createdByName: entries.createdByName,
      firstName: customers.firstName,
      lastName: customers.lastName,
      by: statusHistory.changedBy,
      byId: statusHistory.changedByUserId,
      at: statusHistory.createdAt,
    })
    .from(statusHistory)
    .innerJoin(entries, eq(statusHistory.entryId, entries.id))
    .leftJoin(customers, eq(entries.customerId, customers.id))
    .where(
      and(
        eq(statusHistory.toStatus, "Completed"),
        gte(statusHistory.createdAt, from),
        lt(statusHistory.createdAt, to),
        eq(entries.jobStatus, "Completed"),
        isNull(entries.deletedAt)
      )
    )
    .orderBy(desc(statusHistory.createdAt));

  const ids = [...new Set(rows.map((r) => r.entryId))];
  const [staff, returns, later, photoRows] = await Promise.all([
    db.select({ id: users.id, name: users.name }).from(users),
    ids.length ? db.select().from(buildReturns).where(inArray(buildReturns.entryId, ids)) : Promise.resolve([]),
    // A completion after this range means the job was reopened and finished later: it is counted there.
    ids.length
      ? db
          .select({ entryId: statusHistory.entryId })
          .from(statusHistory)
          .where(and(inArray(statusHistory.entryId, ids), eq(statusHistory.toStatus, "Completed"), gte(statusHistory.createdAt, to)))
      : Promise.resolve([]),
    ids.length ? db.select({ entryId: buildPhotos.entryId }).from(buildPhotos).where(inArray(buildPhotos.entryId, ids)) : Promise.resolve([]),
  ]);
  const photosOf = new Map<number, number>();
  for (const p of photoRows) photosOf.set(p.entryId, (photosOf.get(p.entryId) || 0) + 1);
  const byName = new Map(staff.map((u) => [u.name.trim().toLowerCase(), u]));
  const byId = new Map(staff.map((u) => [u.id, u]));
  const returnOf = new Map(returns.map((r) => [r.entryId, r]));
  const countedLater = new Set(later.map((l) => l.entryId));

  const seen = new Set<number>();
  const out = new Map<string, BonusRow>();
  for (const r of rows) {
    if (seen.has(r.entryId) || countedLater.has(r.entryId)) continue;
    seen.add(r.entryId);
    const who = (r.byId != null ? byId.get(r.byId) : undefined) || byName.get((r.by || "").trim().toLowerCase());
    if (opts.userId != null && who?.id !== opts.userId) continue;
    const name = who?.name || (r.by || "").trim() || "Not recorded";
    const key = who ? `u${who.id}` : `n${name.toLowerCase()}`;
    const row = out.get(key) || { userId: who?.id ?? null, name, online: 0, shop: 0, voided: 0, noPhotos: 0, amount: 0, builds: [] };
    const online = r.createdByName === INTEGRATION_ACTOR;
    const ret = returnOf.get(r.entryId);
    const cause = ret ? RETURN_CAUSES.find((c) => c.key === ret.cause) : undefined;
    const techFault = !!cause?.techFault;
    const inRange = !countFrom || new Date(r.at) >= countFrom;
    const photos = photosOf.get(r.entryId) || 0;
    const photosMissing = online && !techFault && inRange && photos < cfg.photosMin;
    const counts = online && !techFault && inRange && !photosMissing;
    const amount = counts ? cfg.amount : 0;
    if (online) row.online++;
    else row.shop++;
    if (online && techFault) row.voided++;
    if (photosMissing) row.noPhotos++;
    row.amount += amount;
    row.builds.push({
      entryId: r.entryId,
      jobNumber: r.jobNumber || String(r.entryId),
      customer: [r.firstName, r.lastName].filter(Boolean).join(" "),
      vehicle: [r.vehicleYear, r.vehicleMake, r.vehicleModel].filter(Boolean).join(" "),
      online,
      completedAt: new Date(r.at).toISOString(),
      returned: ret ? { cause: ret.cause, label: causeLabel(ret.cause), note: ret.note, techFault } : null,
      photos,
      photosMissing,
      amount,
    });
    out.set(key, row);
  }
  const list = [...out.values()].sort((a, b) => b.amount - a.amount || b.online + b.shop - (a.online + a.shop));
  return {
    from: fromKey,
    to: addDays(toKeyExclusive, -1),
    amountPerBuild: cfg.amount,
    startKey: cfg.startKey,
    rows: list,
    total: list.reduce((n, r) => n + r.amount, 0),
  };
}

export async function getBonusWeek(weekKey?: string, opts: { userId?: number } = {}): Promise<BonusWeek> {
  const s = await getSettings();
  const tz = bonusConfig(s).timezone;
  const today = shopTime(new Date(), tz).dateKey;
  const start = weekStartKey(/^\d{4}-\d{2}-\d{2}$/.test(weekKey || "") ? (weekKey as string) : today);
  return getBonusRange(start, addDays(start, 7), opts);
}

export type ReturnRow = {
  entryId: number;
  jobNumber: string;
  customer: string;
  vehicle: string;
  online: boolean;
  cause: string;
  label: string;
  techFault: boolean;
  note: string;
  rmaNumber: string;
  recordedAt: string;
  recordedBy: string;
  /** Who pressed Completed last on that job, and when. */
  builder: string;
  builtAt: string;
  /** Recorded in the last 90 days. */
  recent: boolean;
};

/** Every recorded return with the technician who built the job, newest first. */
export async function listReturns(limit = 200): Promise<ReturnRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      r: buildReturns,
      jobNumber: entries.jobNumber,
      vehicleYear: entries.vehicleYear,
      vehicleMake: entries.vehicleMake,
      vehicleModel: entries.vehicleModel,
      createdByName: entries.createdByName,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(buildReturns)
    .innerJoin(entries, eq(buildReturns.entryId, entries.id))
    .leftJoin(customers, eq(entries.customerId, customers.id))
    .orderBy(desc(buildReturns.createdAt))
    .limit(limit);
  const ids = rows.map((x) => x.r.entryId);
  const done = ids.length
    ? await db
        .select({ entryId: statusHistory.entryId, by: statusHistory.changedBy, at: statusHistory.createdAt })
        .from(statusHistory)
        .where(and(inArray(statusHistory.entryId, ids), eq(statusHistory.toStatus, "Completed")))
        .orderBy(desc(statusHistory.createdAt))
    : [];
  const since = Date.now() - 90 * 86_400_000;
  // The build a return points at is the last completion before the return was recorded.
  return rows.map((x) => {
    const mine = done.filter((d) => d.entryId === x.r.entryId);
    const built = mine.find((d) => new Date(d.at) <= new Date(x.r.createdAt)) || mine[mine.length - 1];
    const cause = RETURN_CAUSES.find((c) => c.key === x.r.cause);
    return {
      entryId: x.r.entryId,
      jobNumber: x.jobNumber || String(x.r.entryId),
      customer: [x.firstName, x.lastName].filter(Boolean).join(" "),
      vehicle: [x.vehicleYear, x.vehicleMake, x.vehicleModel].filter(Boolean).join(" "),
      online: x.createdByName === INTEGRATION_ACTOR,
      cause: x.r.cause,
      label: cause?.label || x.r.cause,
      techFault: !!cause?.techFault,
      note: x.r.note,
      rmaNumber: x.r.rmaNumber,
      recordedAt: new Date(x.r.createdAt).toISOString(),
      recordedBy: x.r.createdBy,
      builder: (built?.by || "").trim() || "Not recorded",
      builtAt: built ? new Date(built.at).toISOString() : "",
      recent: new Date(x.r.createdAt).getTime() >= since,
    };
  });
}
