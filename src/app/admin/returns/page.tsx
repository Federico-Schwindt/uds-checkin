import Link from "next/link";
import { Card } from "@/components/ui";
import { StatTile } from "@/components/performance-ui";
import { listReturns, RETURN_CAUSES } from "@/lib/bonus";
import { ReturnForm } from "./return-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Returns | UDS Admin" };

const day = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }) : "";

export default async function ReturnsPage() {
  const rows = await listReturns();
  const recent = rows.filter((r) => r.recent);
  const byBuilder = new Map<string, { total: number; fault: number }>();
  const byCause = new Map<string, number>();
  for (const r of recent) {
    const b = byBuilder.get(r.builder) || { total: 0, fault: 0 };
    b.total++;
    if (r.techFault) b.fault++;
    byBuilder.set(r.builder, b);
    byCause.set(r.label, (byCause.get(r.label) || 0) + 1);
  }
  const fault = recent.filter((r) => r.techFault).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Returns</h1>
        <p className="text-sm text-ink-500 mt-0.5">
          Every build that came back, who built it and why. A return caused by the technician takes the bonus for that build away.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Returns, last 90 days" value={recent.length} />
        <StatTile label="Technician error" value={fault} tone={fault ? "bad" : "good"} />
        <StatTile label="Other causes" value={recent.length - fault} />
        <StatTile label="On record in total" value={rows.length} />
      </div>

      <ReturnForm causes={RETURN_CAUSES} />

      {recent.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-bold mb-3">By technician (90 days)</h2>
            <ul className="space-y-2">
              {[...byBuilder.entries()]
                .sort((a, b) => b[1].total - a[1].total)
                .map(([name, n]) => (
                  <li key={name} className="flex items-center justify-between text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="text-ink-600">
                      {n.total} returned{n.fault ? ` · ${n.fault} own error` : ""}
                    </span>
                  </li>
                ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold mb-3">By cause (90 days)</h2>
            <ul className="space-y-2">
              {[...byCause.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([label, n]) => (
                  <li key={label} className="flex items-center justify-between text-sm">
                    <span className="font-medium">{label}</span>
                    <span className="text-ink-600">{n}</span>
                  </li>
                ))}
            </ul>
          </Card>
        </div>
      )}

      <Card className="p-0 overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-ink-500">No returns on record.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {rows.map((r) => (
              <li key={r.entryId} className="px-5 py-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <Link href={`/admin/entries/${r.entryId}`} className="font-semibold hover:underline">
                    #{r.jobNumber}
                  </Link>
                  <span className="text-sm text-ink-600 min-w-0 flex-1 truncate">{[r.vehicle, r.customer].filter(Boolean).join(" · ")}</span>
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                      r.techFault ? "bg-rose-50 text-rose-700" : "bg-ink-100 text-ink-600"
                    }`}
                  >
                    {r.label}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-ink-500">
                  Built by <b className="text-ink-800">{r.builder}</b>
                  {r.builtAt ? ` on ${day(r.builtAt)}` : ""} · return recorded {day(r.recordedAt)}
                  {r.recordedBy ? ` by ${r.recordedBy}` : ""}
                  {r.rmaNumber ? ` · RMA ${r.rmaNumber}` : ""}
                  {r.note ? ` · ${r.note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
