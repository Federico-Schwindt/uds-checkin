import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { answerCheckin } from "@/lib/job-clock";

/** A technician's answer to "why is this job still Ongoing?". */
export async function POST(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return NextResponse.json({ error: "Missing question" }, { status: 400 });
  const r = await answerCheckin(id, session, {
    reason: String(body.reason || ""),
    note: typeof body.note === "string" ? body.note : "",
    hold: body.hold === true,
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
