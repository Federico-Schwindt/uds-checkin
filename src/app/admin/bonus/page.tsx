import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui";
import { StatTile } from "@/components/performance-ui";
import { getSettings } from "@/lib/settings";
import { bonusConfig, getBonusWeek, weekStartKey, RETURN_CAUSES } from "@/lib/bonus";
import { addDays, formatDateKey, shopTime } from "@/lib/work-hours";
import { BonusBuilds, BonusSettings } from "./bonus-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Build bonus | UDS Admin" };

const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;

export default async function BonusPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const cfg = bonusConfig(await getSettings());
  const today = shopTime(new Date(), cfg.timezone).dateKey;
  const thisWeek = weekStartKey(today);
  const weekKey = /^\d{4}-\d{2}-\d{2}$/.test(week || "") ? weekStartKey(week as string) : thisWeek;
  const ledger = await getBonusWeek(weekKey);
  const online = ledger.rows.reduce((n, r) => n + r.online, 0);
  const shop = ledger.rows.reduce((n, r) => n + r.shop, 0);
  const voided = ledger.rows.reduce((n, r) => n + r.voided, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Build bonus</h1>
          <p className="text-sm text-ink-500 mt-0.5">
            Week of {formatDateKey(ledger.from, { month: "long", day: "numeric" })} to{" "}
            {formatDateKey(ledger.to, { month: "long", day: "numeric", year: "numeric" })} · {money(cfg.amount)} for each online
            order, to whoever pressed Completed
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/admin/bonus?week=${addDays(weekKey, -7)}`}
            className="inline-flex items-center justify-center h-10 w-10 rounded-md border border-ink-300 bg-white text-ink-700 hover:bg-ink-50"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </Link>
          {weekKey !== thisWeek && (
            <Link href="/admin/bonus" className="inline-flex items-center h-10 px-4 rounded-md border border-ink-300 bg-white text-sm font-semibold text-ink-700 hover:bg-ink-50">
              This week
            </Link>
          )}
          {weekKey < thisWeek && (
            <Link
              href={`/admin/bonus?week=${addDays(weekKey, 7)}`}
              className="inline-flex items-center justify-center h-10 w-10 rounded-md border border-ink-300 bg-white text-ink-700 hover:bg-ink-50"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>

      <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
        {cfg.visibleToTechs
          ? "Technicians can see their own bonus on their panel."
          : "Only admins see this screen. Technicians see nothing about the bonus until you switch it on below."}
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Bonus this week" value={money(ledger.total)} tone="good" />
        <StatTile label="Online orders built" value={online} />
        <StatTile label="Shop jobs built" value={shop} hint="No bonus on these" />
        <StatTile label="Taken out for a return" value={voided} tone={voided ? "bad" : undefined} hint="Technician's own error" />
      </div>

      {ledger.rows.length === 0 ? (
        <Card className="p-8 text-center text-ink-500">Nothing was completed this week yet.</Card>
      ) : (
        <div className="space-y-4">
          {ledger.rows.map((r) => (
            <Card key={`${r.userId}-${r.name}`} className="p-0 overflow-hidden">
              <div className="flex items-center gap-4 px-5 py-4 border-b border-ink-200">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">{r.name}</p>
                  <p className="text-[13px] text-ink-500">
                    {r.online} online · {r.shop} shop{r.voided ? ` · ${r.voided} taken out` : ""}
                    {r.noPhotos ? ` · ${r.noPhotos} waiting for photos` : ""}
                  </p>
                </div>
                <p className="text-2xl font-extrabold text-emerald-600">{money(r.amount)}</p>
              </div>
              <BonusBuilds builds={r.builds} causes={RETURN_CAUSES} />
            </Card>
          ))}
        </div>
      )}

      <BonusSettings amount={cfg.amount} visible={cfg.visibleToTechs} startKey={cfg.startKey} photosMin={cfg.photosMin} />
    </div>
  );
}
