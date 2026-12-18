import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/**
 * Passkeys: signing in with the phone's own Face ID or fingerprint. The phone
 * keeps a private key that never leaves it and only unlocks for its owner; the
 * station keeps the matching public key. The password keeps working beside it.
 *
 * A passkey belongs to one site name, so one made on the staging address does
 * not work on the live one, and the other way round.
 */
export const PASSKEY_COOKIE = "uds_pk";
const TTL_MS = 5 * 60 * 1000;

function secret(): string {
  return process.env.AUTH_SECRET || "uds-checkin-dev-secret-change-in-prod";
}
const mac = (payload: string) => createHmac("sha256", secret()).update(`passkey.${payload}`).digest("base64url");

/** The site this request came to: the name a passkey is tied to, and the address the phone must report. */
export function relyingParty(req: NextRequest): { id: string; origin: string; name: string } {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost").split(",")[0].trim().toLowerCase();
  const id = host.replace(/:\d+$/, "");
  const local = id === "localhost" || id === "127.0.0.1";
  return { id, origin: `${local ? "http" : "https"}://${host}`, name: "UDS Workstation" };
}

/** The one-time challenge travels in a signed cookie for five minutes; `uid` ties a registration to who started it. */
export function challengeToken(challenge: string, uid = 0): string {
  const payload = Buffer.from(JSON.stringify({ c: challenge, u: uid, e: Date.now() + TTL_MS })).toString("base64url");
  return `${payload}.${mac(payload)}`;
}

export function readChallenge(token: string | undefined | null): { challenge: string; uid: number } | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  try {
    if (!timingSafeEqual(Buffer.from(token.slice(dot + 1)), Buffer.from(mac(payload)))) return null;
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as { c: string; u: number; e: number };
    if (typeof p.c !== "string" || typeof p.e !== "number" || p.e < Date.now()) return null;
    return { challenge: p.c, uid: Number(p.u) || 0 };
  } catch {
    return null;
  }
}

export const challengeCookie = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", maxAge: TTL_MS / 1000, path: "/api/auth/passkey" };

/** "iPhone", "Android phone"… from the browser's own description, to name a passkey in the list. */
export function deviceLabel(userAgent: string | null): string {
  const ua = userAgent || "";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android phone" : "Android tablet";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  return "This device";
}
