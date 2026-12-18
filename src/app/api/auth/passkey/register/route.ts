import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { generateRegistrationOptions, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import { getDb, passkeys } from "@/db";
import { sessionFromRequest } from "@/lib/session";
import { PASSKEY_COOKIE, challengeCookie, challengeToken, deviceLabel, readChallenge, relyingParty } from "@/lib/passkeys";
import { logActivity } from "@/lib/audit";
import { actorLabel } from "@/lib/auth";

/** Step 1 of turning Face ID on: the signed-in person asks for the options their phone needs. */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rp = relyingParty(req);
  const db = await getDb();
  const mine = await db.select().from(passkeys).where(eq(passkeys.userId, session.uid));
  const options = await generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: session.username,
    userDisplayName: session.name,
    userID: new TextEncoder().encode(`uds-user-${session.uid}`),
    attestationType: "none",
    // this device's own Face ID / fingerprint, saved so it can sign in without typing a name
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", userVerification: "required" },
    excludeCredentials: mine.map((p) => ({ id: p.credentialId, transports: p.transports ? (p.transports.split(",") as AuthenticatorTransportFuture[]) : undefined })),
  });
  const res = NextResponse.json(options, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(PASSKEY_COOKIE, challengeToken(options.challenge, session.uid), challengeCookie);
  return res;
}

/** Step 2: the phone's answer. Checked, then its public key is kept for this person. */
export async function POST(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const pending = readChallenge(req.cookies.get(PASSKEY_COOKIE)?.value);
  if (!pending || pending.uid !== session.uid) return NextResponse.json({ error: "That took too long. Try again." }, { status: 400 });
  const rp = relyingParty(req);
  const body = await req.json().catch(() => null);
  try {
    const v = await verifyRegistrationResponse({
      response: body,
      expectedChallenge: pending.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
    });
    if (!v.verified || !v.registrationInfo) throw new Error("not verified");
    const c = v.registrationInfo.credential;
    const db = await getDb();
    await db.insert(passkeys).values({
      userId: session.uid,
      credentialId: c.id,
      publicKey: Buffer.from(c.publicKey).toString("base64url"),
      counter: c.counter,
      transports: (c.transports || []).join(","),
      device: deviceLabel(req.headers.get("user-agent")),
    });
    await logActivity({ action: "auth.passkey_added", entity: "user", entityId: session.uid, actor: actorLabel(session), summary: `${session.name} turned on Face ID / fingerprint sign-in (${deviceLabel(req.headers.get("user-agent"))})`, req });
  } catch {
    return NextResponse.json({ error: "This device could not be set up. Try again." }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PASSKEY_COOKIE, "", { ...challengeCookie, maxAge: 0 });
  return res;
}
