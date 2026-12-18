import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import { getDb, passkeys, users } from "@/db";
import { getSettings } from "@/lib/settings";
import { GATE_COOKIE, gatePassed } from "@/lib/gate";
import { PASSKEY_COOKIE, challengeCookie, challengeToken, readChallenge, relyingParty } from "@/lib/passkeys";
import { completeSignIn } from "@/lib/sign-in";
import { logActivity } from "@/lib/audit";

// Same throttle as the password form: 10 tries per address per minute.
const attempts = new Map<string, { count: number; resetAt: number }>();
function throttled(req: NextRequest): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.resetAt > now && a.count >= 10) return true;
  if (!a || a.resetAt <= now) attempts.set(ip, { count: 1, resetAt: now + 60_000 });
  else a.count++;
  return false;
}

/** Step 1 of signing in with Face ID: a fresh challenge. The phone picks the passkey, so no name is typed. */
export async function GET(req: NextRequest) {
  if (!gatePassed(await getSettings(), req.cookies.get(GATE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Enter the shop password first.", gate: true }, { status: 401 });
  }
  const options = await generateAuthenticationOptions({ rpID: relyingParty(req).id, userVerification: "required", allowCredentials: [] });
  const res = NextResponse.json(options, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(PASSKEY_COOKIE, challengeToken(options.challenge), challengeCookie);
  return res;
}

/** Step 2: the phone's signed answer. A good one signs the person in exactly as their password would. */
export async function POST(req: NextRequest) {
  if (throttled(req)) return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  if (!gatePassed(await getSettings(), req.cookies.get(GATE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Enter the shop password first.", gate: true }, { status: 401 });
  }
  const pending = readChallenge(req.cookies.get(PASSKEY_COOKIE)?.value);
  const body = await req.json().catch(() => null);
  const refuse = () => NextResponse.json({ error: "Face ID sign-in did not work. Use your password." }, { status: 401 });
  if (!pending || typeof body?.id !== "string") return refuse();
  const db = await getDb();
  const [key] = await db.select().from(passkeys).where(eq(passkeys.credentialId, body.id));
  if (!key) return refuse();
  const [user] = await db.select().from(users).where(eq(users.id, key.userId));
  if (!user || !user.active) return refuse();
  const rp = relyingParty(req);
  try {
    const v = await verifyAuthenticationResponse({
      response: body,
      expectedChallenge: pending.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
      credential: {
        id: key.credentialId,
        publicKey: new Uint8Array(Buffer.from(key.publicKey, "base64url")),
        counter: key.counter,
        transports: key.transports ? (key.transports.split(",") as AuthenticatorTransportFuture[]) : undefined,
      },
    });
    if (!v.verified) throw new Error("not verified");
    await db.update(passkeys).set({ counter: v.authenticationInfo.newCounter, lastUsedAt: new Date() }).where(eq(passkeys.id, key.id));
  } catch {
    await logActivity({ action: "auth.failed", entity: "auth", summary: `Failed Face ID / fingerprint sign-in for “${user.username}”`, req });
    return refuse();
  }
  const res = await completeSignIn(user, req, "passkey");
  res.cookies.set(PASSKEY_COOKIE, "", { ...challengeCookie, maxAge: 0 });
  return res;
}
