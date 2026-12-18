import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";
import { verifyPassword } from "@/lib/password";
import { getSettings } from "@/lib/settings";
import { completeSignIn } from "@/lib/sign-in";
import { logActivity } from "@/lib/audit";
import { GATE_COOKIE, gatePassed } from "@/lib/gate";

// Simple in-memory throttle: 10 attempts per IP per minute.
const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.resetAt > now && a.count >= 10) {
    return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  }
  if (!a || a.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    a.count++;
  }

  const body = await req.json().catch(() => ({}));
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!username || !password) {
    return NextResponse.json({ error: "Enter your username and password" }, { status: 400 });
  }

  if (!gatePassed(await getSettings(), req.cookies.get(GATE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Enter the shop password first.", gate: true }, { status: 401 });
  }

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.username, username));

  // Same message for unknown user and wrong password, so the form can't be used
  // to enumerate accounts.
  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    await logActivity({
      action: "auth.failed",
      entity: "auth",
      summary: `Failed sign-in attempt for “${username}”`,
      req,
    });
    return NextResponse.json({ error: "Incorrect username or password" }, { status: 401 });
  }

  return completeSignIn(user, req);
}
