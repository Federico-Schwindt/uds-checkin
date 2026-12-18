import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { maybeSendReports } from "@/lib/reports";

/** Sends whichever report is due. For a scheduler: `Authorization: Bearer CRON_SECRET`. */
export async function POST(req: NextRequest) {
  const isAdmin = sessionFromRequest(req)?.role === "admin";
  const secret = process.env.CRON_SECRET;
  if (!isAdmin && !(secret && req.headers.get("authorization") === `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  return NextResponse.json({ sent: await maybeSendReports() });
}

export const GET = POST;
