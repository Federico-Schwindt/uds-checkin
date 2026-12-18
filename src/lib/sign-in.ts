import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";
import { AUTH_COOKIE, createSessionToken, type Role } from "@/lib/auth";
import { getSettings, toShopConfig } from "@/lib/settings";
import { checkWorkHours, shiftEndTimestamp } from "@/lib/work-hours";
import { recordArrival } from "@/lib/attendance";
import { logActivity } from "@/lib/audit";

/**
 * What happens once someone has proved who they are, by password or by passkey
 * (Face ID, fingerprint): the opening-hours check, the arrival record and the
 * session cookie. Both ways of signing in end here, so they follow the same rules.
 */
export async function completeSignIn(user: typeof users.$inferSelect, req: NextRequest, method: "password" | "passkey" = "password") {
  const db = await getDb();
  const settings = await getSettings();
  const config = toShopConfig(settings);
  const role = (user.role === "admin" ? "admin" : "tech") as Role;
  const signedInAt = new Date();

  // Technicians may only badge in during the posted opening hours.
  if (role !== "admin" && !user.bypassWorkHours) {
    const check = checkWorkHours(signedInAt, config.workHours, {
      timezone: config.timezone,
      earlyMinutes: config.earlyLoginMinutes,
      lateMinutes: config.lateLoginMinutes,
    });
    if (!check.allowed) {
      await logActivity({
        action: "auth.outside_hours",
        entity: "auth",
        entityId: user.id,
        actor: user.name,
        summary: `${user.name} tried to sign in outside working hours`,
        details: { reason: check.reason },
        req,
      });
      return NextResponse.json({ error: check.reason, outsideHours: true }, { status: 403 });
    }
  }

  const expiresAt =
    role === "admin"
      ? Date.now() + (Number(settings.sessionDays) || 30) * 24 * 60 * 60 * 1000
      : shiftEndTimestamp(signedInAt, config.workHours, config.timezone, config.shiftSessionGraceMinutes);

  let arrival = null;
  try {
    arrival = await recordArrival(user.id, signedInAt, config);
  } catch (err) {
    // Never block a sign-in because the attendance row failed.
    console.error("attendance record failed", err);
  }

  await db.update(users).set({ lastLoginAt: signedInAt }).where(eq(users.id, user.id));

  if (arrival?.first) {
    await logActivity({
      action: "attendance.arrival",
      entity: "user",
      entityId: user.id,
      actor: user.name,
      summary: `${user.name} clocked in${arrival.late ? ` — ${arrival.minutesLate} min late` : ""}`,
      details: {
        workDate: arrival.dateKey,
        arrivalMinutes: arrival.arrivalMinutes,
        scheduledStart: arrival.scheduledStart,
        late: arrival.late,
      },
      req,
    });
  }

  const res = NextResponse.json({
    ok: true,
    method,
    user: { id: user.id, name: user.name, username: user.username, role },
    arrival,
    redirect: role === "admin" ? "/admin" : "/",
  });
  res.cookies.set(
    AUTH_COOKIE,
    createSessionToken({ uid: user.id, role, name: user.name, username: user.username, exp: expiresAt }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: Math.max(60, Math.floor((expiresAt - Date.now()) / 1000)),
      path: "/",
    }
  );
  return res;
}
