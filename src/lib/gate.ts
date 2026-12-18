import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppSettings } from "@/lib/settings";

/**
 * The shop password: one shared password a device must give before it is even
 * shown who works here. It comes before, not instead of, each person's own.
 */
export const GATE_COOKIE = "uds_gate";
export const GATE_DAYS = 30;

function mac(payload: string, hash: string): string {
  // The password's own hash is part of the key, so changing the password signs every device out of the gate.
  const key = `${process.env.AUTH_SECRET || "uds-checkin-dev-secret-change-in-prod"}:${hash}`;
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function gateRequired(s: Partial<AppSettings>): boolean {
  return typeof s.shopPasswordHash === "string" && s.shopPasswordHash.length > 20;
}

export function createGateToken(s: Partial<AppSettings>, now = Date.now()): string {
  const exp = String(now + GATE_DAYS * 86_400_000);
  return `${exp}.${mac(exp, String(s.shopPasswordHash))}`;
}

/** True when no shop password is set, or this device has already given it. */
export function gatePassed(s: Partial<AppSettings>, token: string | undefined | null): boolean {
  if (!gateRequired(s)) return true;
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const expected = mac(exp, String(s.shopPasswordHash));
  try {
    return timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}
