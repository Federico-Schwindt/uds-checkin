import { NextRequest, NextResponse } from "next/server";
import { buildDaily, buildWeekly, deliverReport } from "@/lib/reports";

// The weekly report may wait on a written summary.
export const maxDuration = 150;

/** Build a report now. `send: true` also delivers it; otherwise it is only filed for reading. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { kind?: string; send?: boolean };
  const kind = body.kind === "open" || body.kind === "close" || body.kind === "weekly" ? body.kind : null;
  if (!kind) return NextResponse.json({ error: "Unknown report." }, { status: 400 });
  const report = kind === "weekly" ? await buildWeekly() : await buildDaily(kind);
  const delivery = await deliverReport(report, { send: body.send === true });
  return NextResponse.json({ ok: true, ...delivery });
}
