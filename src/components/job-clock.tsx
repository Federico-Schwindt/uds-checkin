"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlarmClock, ArrowRight, CircleCheck, PauseCircle, Timer } from "lucide-react";
import { Button, Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  CHECKIN_REASONS,
  formatClockFace,
  formatDuration,
  type ClockLevel,
  type JobClock,
} from "@/lib/job-clock-shared";

type ClockFeed = { enabled: boolean; thresholdMinutes?: number; shopOpen: boolean; clocks: JobClock[] };

const LEVEL: Record<ClockLevel, { ring: string; text: string; bar: string; chip: string; label: string }> = {
  ok: { ring: "border-emerald-400/40", text: "text-emerald-400", bar: "bg-emerald-400", chip: "bg-emerald-400/15 text-emerald-300", label: "On time" },
  warn: { ring: "border-amber-400/50", text: "text-amber-400", bar: "bg-amber-400", chip: "bg-amber-400/15 text-amber-300", label: "Almost at the limit" },
  over: { ring: "border-rose-500/60", text: "text-rose-400", bar: "bg-rose-500", chip: "bg-rose-500/15 text-rose-300", label: "Over the limit" },
};

/** Polls the signed-in person's clocks. One shared hook so the panel and the overlay agree. */
export function useJobClocks(intervalMs = 30_000) {
  const [feed, setFeed] = useState<ClockFeed | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/tech/clock", { cache: "no-store" });
      if (res.ok) setFeed(await res.json());
    } catch {
      // Offline for a moment — keep showing what we had.
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates happen after the fetch resolves
    load();
    const id = setInterval(load, intervalMs);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [intervalMs, load]);
  return { feed, reload: load };
}

/** The dark clock card: one per job the technician has Ongoing. */
export function ClockCard({ clock, shopOpen, showOwner }: { clock: JobClock; shopOpen: boolean; showOwner?: boolean }) {
  const lv = LEVEL[clock.level];
  const pct = Math.min(100, Math.round((clock.shiftMinutes / Math.max(1, clock.thresholdMinutes)) * 100));
  return (
    <Link
      href={`/entry/${clock.entryId}`}
      className={cn(
        "block rounded-2xl bg-ink-950 text-white border-2 p-4 sm:p-5 transition-transform active:scale-[0.99] hover:bg-ink-900",
        lv.ring
      )}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-400">
            {clock.online ? "Online order" : "Shop job"} · #{clock.jobNumber}
            {showOwner && clock.userName ? ` · ${clock.userName}` : ""}
          </p>
          <p className="mt-1 text-lg font-bold leading-tight truncate">{clock.customer || "No customer name"}</p>
          <p className="text-[13px] text-ink-300 truncate">{clock.vehicle || "No vehicle"}</p>
        </div>
        <div className="text-right shrink-0">
          <p className={cn("font-mono text-4xl sm:text-5xl font-bold tabular-nums leading-none", lv.text)}>
            {formatClockFace(clock.shiftMinutes)}
          </p>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-ink-400">hours : minutes</p>
        </div>
      </div>
      <div className="mt-4 h-2 rounded-full bg-white/10 overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", lv.bar)} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex items-center gap-2 flex-wrap text-[12px]">
        <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold", lv.chip)}>
          {clock.pending ? <AlarmClock className="w-3.5 h-3.5" /> : <Timer className="w-3.5 h-3.5" />}
          {clock.pending ? "Waiting for your answer" : lv.label}
        </span>
        {!shopOpen && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold bg-white/10 text-ink-300">
            <PauseCircle className="w-3.5 h-3.5" /> Paused — shop closed
          </span>
        )}
        {!clock.pending && shopOpen && (
          <span className="text-ink-400">
            {clock.minutesToCheckin > 0
              ? `Check-in in ${formatDuration(clock.minutesToCheckin)}`
              : "Check-in due"}
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-1 text-ink-400 font-semibold">
          Open job <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </Link>
  );
}

/** "My job now" on the technician panel. Renders nothing while the clock is off. */
export function MyJobClocks() {
  const { feed } = useJobClocks();
  if (!feed?.enabled) return null;
  if (!feed.clocks.length) {
    return (
      <div className="rounded-2xl bg-ink-950 text-white px-5 py-4 flex items-center gap-3">
        <CircleCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        <div>
          <p className="font-bold">No job on the clock</p>
          <p className="text-[13px] text-ink-300">
            Set a job to Ongoing and its clock starts. It only counts shop hours and stops when the job is completed or on hold.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">
        My job{feed.clocks.length === 1 ? "" : "s"} now
      </p>
      <div className={cn("grid gap-3", feed.clocks.length > 1 && "lg:grid-cols-2")}>
        {feed.clocks.map((c) => (
          <ClockCard key={c.entryId} clock={c} shopOpen={feed.shopOpen} />
        ))}
      </div>
    </div>
  );
}

/**
 * The question itself. Sits over every screen until it is answered: the
 * manager asked for an answer, not a notification that can be swiped away.
 */
export function CheckinPrompt() {
  const { feed, reload } = useJobClocks();
  const waiting = feed?.enabled ? feed.clocks.filter((c) => c.pending) : [];
  const clock = waiting[0];
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [hold, setHold] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pendingId = clock?.pending?.id;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new question starts from a blank form
    setReason("");
    setNote("");
    setHold(true);
    setError("");
  }, [pendingId]);

  if (!clock || !clock.pending) return null;
  const chosen = CHECKIN_REASONS.find((r) => r.key === reason);

  const send = async () => {
    if (!chosen || busy) return;
    if (chosen.needsNote && !note.trim()) {
      setError("Add a short note so your manager knows what is going on.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/tech/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: clock.pending!.id, reason: chosen.key, note, hold: !!chosen.hold && hold }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 409) {
        setError(j.error || "Could not save. Try again.");
        return;
      }
      await reload();
      // The jobs list and the job page show the status; make them catch up.
      if (j.movedOnHold) window.location.reload();
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-title"
        className="w-full sm:max-w-xl max-h-dvh overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl animate-sheet-up"
      >
        <div className="bg-ink-950 text-white px-5 py-5 sm:rounded-t-3xl rounded-t-3xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-300 flex items-center gap-1.5">
            <AlarmClock className="w-4 h-4" /> Job clock · question {clock.pending.round}
          </p>
          <h2 id="checkin-title" className="mt-1.5 text-xl font-bold leading-snug">
            Order #{clock.jobNumber} has been Ongoing for {formatDuration(clock.shiftMinutes)}. Why is it not done?
          </h2>
          <p className="mt-1 text-[13px] text-ink-300 truncate">
            {[clock.customer, clock.vehicle].filter(Boolean).join(" · ")}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid sm:grid-cols-2 gap-2.5">
            {CHECKIN_REASONS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  setReason(r.key);
                  setError("");
                }}
                className={cn(
                  "min-h-14 px-4 py-3 rounded-2xl border-2 text-left text-[15px] font-semibold transition-all active:scale-[0.98]",
                  reason === r.key
                    ? "border-brand-600 bg-brand-50 text-brand-900"
                    : "border-ink-200 bg-white text-ink-800 hover:border-ink-400"
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          {chosen && (
            <div className="mt-4 space-y-3 animate-fade-up">
              {(chosen.prompt || chosen.needsNote) && (
                <label className="block">
                  <span className="text-[13px] font-semibold text-ink-700">
                    {chosen.prompt || "Note"}
                    {chosen.needsNote ? "" : " (optional)"}
                  </span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, 500))}
                    onKeyDown={(e) => e.key === "Enter" && send()}
                    autoFocus
                    className="mt-1.5 w-full h-12 px-3.5 rounded-xl border border-ink-300 bg-white text-[15px] focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25"
                  />
                </label>
              )}
              {chosen.hold && (
                <button
                  type="button"
                  onClick={() => setHold((v) => !v)}
                  className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 rounded-2xl border-2 text-left transition-colors",
                    hold ? "border-orange-400 bg-orange-50" : "border-ink-200 bg-white"
                  )}
                >
                  <span
                    className={cn(
                      "w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0",
                      hold ? "bg-orange-500 border-orange-500 text-white" : "border-ink-300"
                    )}
                  >
                    {hold ? "✓" : ""}
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold text-ink-900">Move this job to On hold</span>
                    <span className="block text-[13px] text-ink-600">
                      The clock stops until you set it back to Ongoing.
                    </span>
                  </span>
                </button>
              )}
            </div>
          )}

          {error && <p className="mt-3 text-sm font-medium text-brand-700">{error}</p>}

          <Button size="lg" className="mt-4 w-full" onClick={send} disabled={!chosen || busy}>
            {busy ? <Spinner className="w-5 h-5" /> : null} Send answer
          </Button>
          <p className="mt-3 text-center text-[12px] text-ink-500">
            Your manager sees this answer. {waiting.length > 1 ? `${waiting.length - 1} more job${waiting.length === 2 ? "" : "s"} to answer after this one.` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
