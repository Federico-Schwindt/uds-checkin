import { NextRequest, NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";
import { verifyPassword } from "@/lib/password";
import { createGateToken, GATE_COOKIE, GATE_DAYS, gateRequired } from "@/lib/gate";
import { logActivity } from "@/lib/audit";

// 8 tries per address per 5 minutes.
const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.resetAt > now && a.count >= 8) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }
  if (!a || a.resetAt <= now) attempts.set(ip, { count: 1, resetAt: now + 300_000 });
  else a.count++;

  const s = await getSettings();
  if (!gateRequired(s)) return NextResponse.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  if (!verifyPassword(String(body.password || ""), String(s.shopPasswordHash))) {
    await logActivity({ action: "auth.gate_failed", entity: "auth", summary: "Wrong shop password", req });
    return NextResponse.json({ error: "That is not the shop password." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(GATE_COOKIE, createGateToken(s), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: GATE_DAYS * 86_400,
  });
  return res;
}
