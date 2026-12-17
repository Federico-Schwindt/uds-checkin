/**
 * Password shape, shared by the sign-in screen and the admin password form. Kept apart
 * from `password.ts` so the browser never pulls node:crypto in with it.
 *
 * Owner, 2026-12-17: normal passwords (letters, numbers and symbols) instead of a numeric
 * keypad PIN. The PIN_* names stay so older imports keep working.
 */
export const PIN_MIN = 4;
export const PIN_MAX = 64;

export function isValidPin(pin: string): boolean {
  const p = pin || "";
  return p.length >= PIN_MIN && p.length <= PIN_MAX && p.trim() === p && !/[\u0000-\u001f\u007f]/.test(p);
}
