/**
 * The job clock's vocabulary, shared by the server and the screens. No server
 * imports here — the browser bundles this file.
 */

export type CheckinReason = {
  key: string;
  label: string;
  /** Offers to move the job to On hold, which stops the clock. */
  hold?: boolean;
  /** A short note is required. */
  needsNote?: boolean;
  /** What to ask for in the note. */
  prompt?: string;
};

/** Approved by the owner on 2026-12-18. Neutral wording on purpose: people answer honestly when no option is an insult. */
export const CHECKIN_REASONS: CheckinReason[] = [
  { key: "other_job", label: "Helping with another job or task", prompt: "Which job or task?" },
  { key: "parts", label: "Waiting for parts", hold: true, prompt: "Which part?" },
  { key: "customer", label: "Waiting for the customer", hold: true, prompt: "Waiting for what?" },
  { key: "rework", label: "Measurement or build mistake, redoing it", prompt: "What went wrong?" },
  { key: "machine", label: "Machine or tool problem", prompt: "Which machine or tool?" },
  { key: "bigger", label: "Bigger job than normal", prompt: "How much longer?" },
  { key: "unwell", label: "Not feeling well" },
  { key: "other", label: "Other", needsNote: true, prompt: "What is going on?" },
];

export function reasonLabel(key: string): string {
  return CHECKIN_REASONS.find((r) => r.key === key)?.label || key || "No reason given";
}

export type ClockLevel = "ok" | "warn" | "over";

export type JobClock = {
  entryId: number;
  jobNumber: string;
  customer: string;
  vehicle: string;
  /** True for a work order sent by the online store. */
  online: boolean;
  userId: number | null;
  userName: string;
  /** ISO instant of the move to Ongoing that the clock is running from. */
  startedAt: string;
  /** Shop minutes on the clock so far. */
  shiftMinutes: number;
  /** The same to the second, for a face that ticks. */
  shiftSeconds: number;
  thresholdMinutes: number;
  /** Shop minutes until the next check-in question; 0 when one is waiting. */
  minutesToCheckin: number;
  level: ClockLevel;
  pending: { id: number; round: number; askedAt: string } | null;
  lastReason: string;
};

/** "2 h 30 min", "45 min", "3 h". */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** "2:30" for the big clock face. */
export function formatClockFace(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
