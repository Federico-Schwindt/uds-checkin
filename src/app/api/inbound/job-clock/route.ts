import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { tickJobClock } from "@/lib/job-clock";

/**
 * One pass of the job clock, for a scheduler: `Authorization: Bearer CRON_SECRET`.
 * An admin session works too, for a manual run. Open screens also tick the clock
 * (see /api/tech/clock); this is what covers the minutes when nobody has one open.
 */
export async function POST(req: NextRequest) {
  const isAdmin = sessionFromRequest(req)?.role === "admin";
  const secret = process.env.CRON_SECRET;
  const authorized = isAdmin || (!!secret && req.headers.get("authorization") === `Bearer ${secret}`);
  if (!authorized) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  return NextResponse.json(await tickJobClock());
}

export const GET = POST;
