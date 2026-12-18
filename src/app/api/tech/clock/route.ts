import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { clockConfig, getJobClocks, maybeTickJobClock } from "@/lib/job-clock";
import { isShopOpen } from "@/lib/work-hours";

/**
 * The signed-in person's running job clocks and any question waiting for them.
 * Every open screen polls this, which is also what keeps the clock ticking when
 * no scheduler is calling /api/inbound/job-clock.
 */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  await maybeTickJobClock(now);
  const cfg = clockConfig(await getSettings());
  if (!cfg.enabled) return NextResponse.json({ enabled: false, clocks: [], shopOpen: false });
  const clocks = await getJobClocks(now, cfg, { userId: session.uid });
  return NextResponse.json(
    {
      enabled: true,
      thresholdMinutes: cfg.thresholdMinutes,
      shopOpen: isShopOpen(now, cfg.workHours, cfg.timezone),
      clocks,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
