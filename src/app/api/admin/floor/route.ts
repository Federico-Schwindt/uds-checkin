import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";
import { clockConfig, getJobClocks, maybeTickJobClock, recentCheckins } from "@/lib/job-clock";
import { isShopOpen } from "@/lib/work-hours";
import { getTvKey } from "@/lib/tv-board";

/** Every running clock and the latest questions, for the manager's floor view. */
export async function GET() {
  const now = new Date();
  await maybeTickJobClock(now);
  const cfg = clockConfig(await getSettings());
  const [clocks, checkins, tvKey] = await Promise.all([getJobClocks(now, cfg), recentCheckins(40), getTvKey()]);
  return NextResponse.json(
    {
      enabled: cfg.enabled,
      thresholdMinutes: cfg.thresholdMinutes,
      startAt: cfg.startAt ? cfg.startAt.toISOString() : null,
      shopOpen: isShopOpen(now, cfg.workHours, cfg.timezone),
      clocks,
      checkins,
      tvKey,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
