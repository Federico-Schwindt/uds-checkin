import { Card } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { recentReports } from "@/lib/reports";
import { ReportControls } from "./report-controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports | UDS Admin" };

const KIND: Record<string, string> = { open: "Morning brief", close: "End of day", weekly: "Weekly report" };

export default async function ReportsPage() {
  const [s, rows] = await Promise.all([getSettings(), recentReports()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-ink-500 mt-0.5">
          A brief five minutes after the shop opens, another five minutes after it closes, and a written report every Monday
          morning. They go to {s.jobClockNotifyPhone || "the phone set in Settings"}
          {s.jobClockNotifyEmail ? ` and ${s.jobClockNotifyEmail}` : ""}.
        </p>
      </div>
      <ReportControls enabled={s.reportsEnabled === true} />
      {rows.length === 0 ? (
        <Card className="p-8 text-center text-ink-500">No reports yet. Build one above to see what they look like.</Card>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-brand-50 text-brand-700">
                  {KIND[r.kind] || r.kind}
                </span>
                <h2 className="font-bold">{r.title}</h2>
                <span className="text-[12px] text-ink-400 ml-auto">
                  {new Date(r.createdAt).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-800 whitespace-pre-wrap">{r.body}</p>
              <p className="mt-3 text-[12px] text-ink-400">Delivery — {r.delivery}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
