import Link from "next/link";
import { and, eq, isNull, lt } from "drizzle-orm";
import { entries, getDb } from "@/db";
import { getSettings } from "@/lib/settings";
import { clockConfig, getJobClocks } from "@/lib/job-clock";
import { formatDuration } from "@/lib/job-clock-shared";
import { listReturns } from "@/lib/bonus";

const BAR = { ok: "bg-brand-600", warn: "bg-amber-500", over: "bg-signal-500" } as const;

/**
 * The top of the dashboard: who is on what and for how long, beside the short
 * list of things only the manager can settle.
 */
export async function BenchPanel() {
  const now = new Date();
  const cfg = clockConfig(await getSettings());
  const db = await getDb();
  const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000);
  const [clocks, stale, returns] = await Promise.all([
    getJobClocks(now, { ...cfg, startAt: cfg.enabled ? cfg.startAt : null }),
    db
      .select({ id: entries.id, jobNumber: entries.jobNumber, reason: entries.onHoldReason, updatedAt: entries.updatedAt })
      .from(entries)
      .where(and(eq(entries.jobStatus, "On hold"), isNull(entries.deletedAt), lt(entries.updatedAt, twoDaysAgo)))
      .limit(4),
    listReturns(20),
  ]);

  const needs: Array<{ key: string; href: string; title: string; sub: string; urgent?: boolean }> = [];
  for (const c of clocks) {
    if (c.pending) {
      needs.push({
        key: `q${c.entryId}`,
        href: "/admin/floor",
        title: `${c.userName || "Nobody"} has not answered on #${c.jobNumber}`,
        sub: "Asked why the job is not done",
        urgent: true,
      });
    } else if (c.level === "over") {
      needs.push({
        key: `o${c.entryId}`,
        href: `/admin/entries/${c.entryId}`,
        title: `#${c.jobNumber} is over the limit`,
        sub: `${formatDuration(c.shiftMinutes)} on the clock, ${c.userName || "nobody"}`,
        urgent: true,
      });
    }
  }
  for (const h of stale) {
    const days = Math.floor((now.getTime() - new Date(h.updatedAt).getTime()) / 86_400_000);
    needs.push({
      key: `h${h.id}`,
      href: `/admin/entries/${h.id}`,
      title: `#${h.jobNumber || h.id} on hold ${days} days`,
      sub: h.reason || "No reason given",
    });
  }
  for (const r of returns.filter((x) => x.recent && x.cause === "other").slice(0, 3)) {
    needs.push({ key: `r${r.entryId}`, href: "/admin/returns", title: `Return to review, #${r.jobNumber}`, sub: `Built by ${r.builder}, cause not set` });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
      <section className="bg-white border border-ink-200 rounded-md overflow-hidden">
        <header className="flex items-baseline gap-3 px-5 py-3.5 border-b-2 border-brand-600">
          <h2>On the bench</h2>
          <span className="text-[14px] text-ink-500">
            {cfg.enabled ? `Limit ${formatDuration(cfg.thresholdMinutes)} of shop time per job` : "The job clock is switched off"}
          </span>
          <Link href="/admin/floor" className="ml-auto text-[14px] font-semibold text-brand-600 hover:text-brand-800">
            Live floor
          </Link>
        </header>
        {clocks.length === 0 ? (
          <p className="px-5 py-8 text-ink-500">Nothing on the bench. A job appears here when it is set to Ongoing.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[13px] text-ink-500">
                  <th className="font-medium px-5 py-2">Technician</th>
                  <th className="font-medium px-5 py-2">Job</th>
                  <th className="font-medium px-5 py-2">Time on job</th>
                  <th className="font-medium px-5 py-2">Against the limit</th>
                </tr>
              </thead>
              <tbody>
                {clocks.map((c) => {
                  // The bar runs to one and a half times the limit, so an overrun shows past the mark.
                  const pct = Math.min(100, (c.shiftMinutes / (c.thresholdMinutes * 1.5)) * 100);
                  const left = c.thresholdMinutes - c.shiftMinutes;
                  const status = c.pending
                    ? "Waiting for an answer"
                    : c.level === "over"
                      ? `Over by ${formatDuration(-left)}`
                      : c.level === "warn"
                        ? `${formatDuration(left)} left`
                        : "On time";
                  return (
                    <tr key={c.entryId} className="border-t border-ink-200">
                      <td className={`px-5 py-3 font-semibold ${c.level === "over" ? "shadow-[inset_4px_0_0_var(--color-signal-500)]" : ""}`}>
                        {c.userName || "Unassigned"}
                      </td>
                      <td className="px-5 py-3">
                        <Link href={`/admin/entries/${c.entryId}`} className="font-semibold hover:text-brand-700">
                          {c.vehicle || "No vehicle on file"}
                        </Link>
                        <span className="block text-[13.5px] text-ink-500">
                          #{c.jobNumber}, {c.online ? "online order" : "shop job"}
                        </span>
                      </td>
                      <td
                        className={`px-5 py-3 font-[family-name:var(--font-display)] text-[26px] font-semibold tabular-nums whitespace-nowrap ${
                          c.level === "over" ? "text-signal-500" : ""
                        }`}
                      >
                        {Math.floor(c.shiftMinutes / 60)}:{String(c.shiftMinutes % 60).padStart(2, "0")}
                      </td>
                      <td className="px-5 py-3 min-w-[190px]">
                        <div className="relative h-[7px] bg-ink-200">
                          <div className={`h-full ${BAR[c.level]}`} style={{ width: `${pct}%` }} />
                          <span className="absolute -top-1 -bottom-1 left-[66.666%] w-0.5 bg-ink-900" />
                        </div>
                        <span
                          className={`block mt-1.5 text-[13.5px] ${
                            c.level === "over" ? "text-signal-600 font-semibold" : c.level === "warn" ? "text-amber-700" : "text-ink-500"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border border-ink-200 rounded-md overflow-hidden self-start">
        <header className="flex items-baseline gap-3 px-5 py-3.5 border-b-2 border-brand-600">
          <h2>Needs you</h2>
          <span className="text-[14px] text-ink-500">{needs.length}</span>
        </header>
        {needs.length === 0 ? (
          <p className="px-5 py-8 text-ink-500">Nothing is waiting on you.</p>
        ) : (
          needs.slice(0, 7).map((n) => (
            <Link
              key={n.key}
              href={n.href}
              className={`block px-5 py-3 border-t border-ink-200 first:border-t-0 hover:bg-ink-50 ${
                n.urgent ? "shadow-[inset_4px_0_0_var(--color-signal-500)]" : ""
              }`}
            >
              <span className="block font-semibold">{n.title}</span>
              <span className="block text-[13.5px] text-ink-500">{n.sub}</span>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
