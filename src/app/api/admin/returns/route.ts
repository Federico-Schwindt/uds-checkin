import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { buildReturns, entries, getDb } from "@/db";
import { sessionFromRequest } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import { RETURN_CAUSES } from "@/lib/bonus";

/** Record that a build came back and why (or fix the record). The proxy keeps this to admins. */
export async function POST(req: NextRequest) {
  const session = sessionFromRequest(req);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const cause = String(body.cause || "");
  if (!RETURN_CAUSES.some((c) => c.key === cause)) {
    return NextResponse.json({ error: "Pick a cause for the return." }, { status: 400 });
  }
  const db = await getDb();
  const jobNumber = String(body.jobNumber || "").trim().replace(/^#/, "");
  const entryId = Number(body.entryId);
  const [entry] = await db
    .select({ id: entries.id, jobNumber: entries.jobNumber })
    .from(entries)
    .where(and(entryId > 0 ? eq(entries.id, entryId) : eq(entries.jobNumber, jobNumber), isNull(entries.deletedAt)))
    .limit(1);
  if (!entry) return NextResponse.json({ error: "No job with that number." }, { status: 404 });

  const values = {
    cause,
    note: String(body.note || "").trim().slice(0, 500),
    rmaNumber: String(body.rmaNumber || "").trim().slice(0, 40),
    createdBy: session?.name || "",
  };
  await db
    .insert(buildReturns)
    .values({ entryId: entry.id, ...values })
    .onConflictDoUpdate({ target: buildReturns.entryId, set: values });
  await logActivity({
    action: "return.recorded",
    entity: "entry",
    entityId: entry.id,
    req,
    actor: session?.name || "",
    summary: `Return recorded for job ${entry.jobNumber || entry.id}: ${cause}`,
  });
  return NextResponse.json({ ok: true, entryId: entry.id });
}

/** Take a return record away (it was entered by mistake). */
export async function DELETE(req: NextRequest) {
  const session = sessionFromRequest(req);
  const entryId = Number(req.nextUrl.searchParams.get("entryId"));
  if (!(entryId > 0)) return NextResponse.json({ error: "Missing job." }, { status: 400 });
  const db = await getDb();
  await db.delete(buildReturns).where(eq(buildReturns.entryId, entryId));
  await logActivity({
    action: "return.removed",
    entity: "entry",
    entityId: entryId,
    req,
    actor: session?.name || "",
    summary: `Return record removed for job ${entryId}`,
  });
  return NextResponse.json({ ok: true });
}
