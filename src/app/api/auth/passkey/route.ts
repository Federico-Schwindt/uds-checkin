import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb, passkeys } from "@/db";
import { sessionFromRequest } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import { actorLabel } from "@/lib/auth";

/** The devices the signed-in person can sign in from with Face ID or a fingerprint. */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getDb();
  const rows = await db
    .select({ id: passkeys.id, device: passkeys.device, createdAt: passkeys.createdAt, lastUsedAt: passkeys.lastUsedAt })
    .from(passkeys)
    .where(eq(passkeys.userId, session.uid))
    .orderBy(asc(passkeys.id));
  return NextResponse.json({ passkeys: rows }, { headers: { "Cache-Control": "no-store" } });
}

/** Take a device off: your own, or anyone's for an admin (a lost phone). */
export async function DELETE(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const db = await getDb();
  const where = session.role === "admin" ? eq(passkeys.id, id) : and(eq(passkeys.id, id), eq(passkeys.userId, session.uid));
  const gone = await db.delete(passkeys).where(where).returning({ id: passkeys.id, userId: passkeys.userId, device: passkeys.device });
  if (!gone.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await logActivity({ action: "auth.passkey_removed", entity: "user", entityId: gone[0].userId, actor: actorLabel(session), summary: `Face ID / fingerprint sign-in removed (${gone[0].device})`, req });
  return NextResponse.json({ ok: true });
}
