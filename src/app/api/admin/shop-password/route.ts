import { NextRequest, NextResponse } from "next/server";
import { setSettings } from "@/lib/settings";
import { hashPassword } from "@/lib/password";
import { sessionFromRequest } from "@/lib/session";
import { actorLabel } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

/** Set, change or remove the shop password. An empty password removes it. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  const password = String(body.password || "");
  if (password && (password.length < 4 || password.length > 64)) {
    return NextResponse.json({ error: "Use 4 to 64 characters." }, { status: 400 });
  }
  await setSettings({ shopPasswordHash: password ? hashPassword(password) : "" });
  await logActivity({
    action: "settings.shop_password",
    entity: "settings",
    summary: password ? "Shop password set" : "Shop password removed",
    actor: actorLabel(sessionFromRequest(req)),
    req,
  });
  return NextResponse.json({ ok: true, set: !!password });
}
