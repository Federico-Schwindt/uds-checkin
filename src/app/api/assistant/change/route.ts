import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { resolveChange } from "@/lib/assistant";
import { logActivity } from "@/lib/audit";
import { actorLabel } from "@/lib/auth";

/** The administrator's answer to a store change the assistant proposed: confirm, cancel or undo. */
export async function POST(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") return NextResponse.json({ error: "Only the administrator can change the store." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const messageId = Number(body?.messageId);
  const index = Number(body?.index);
  const action = body?.action;
  if (!Number.isInteger(messageId) || !Number.isInteger(index) || index < 0 || !["confirm", "cancel", "undo"].includes(action)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const r = await resolveChange(session.uid, session.name || "", messageId, index, action);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  const a = r.attachment;
  if (a && a.kind === "change" && action !== "cancel") {
    await logActivity({
      action: action === "confirm" ? "store.catalog_update" : "store.catalog_undo",
      entity: "store_product",
      entityId: a.productId,
      summary: `Store ${a.sku}: ${action === "confirm" ? a.changes.map((c) => `${c.field} ${c.from} → ${c.to}`).join("; ") : "change undone"}`,
      details: { sku: a.sku, changes: a.changes },
      actor: actorLabel(session),
      req,
    });
  }
  return NextResponse.json({ attachment: a });
}
