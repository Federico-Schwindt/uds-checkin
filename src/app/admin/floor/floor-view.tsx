"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlarmClock, CircleCheck, MonitorPlay, PauseCircle, Radio } from "lucide-react";
import { Card, Spinner } from "@/components/ui";
import { ClockCard } from "@/components/job-clock";
import { formatDuration, type JobClock } from "@/lib/job-clock-shared";
import { cn, formatDateTime } from "@/lib/utils";

type Checkin = {
  id: number;
  entryId: number;
  jobNumber: string;
  customer: string;
  userName: string;
  round: number;
  shiftMinutes: number;
  askedAt: string;
  answeredAt: string | null;
  reasonLabel: string;
  note: string;
  movedOnHold: boolean;
  escalated: boolean;
  closed: boolean;
  notifyChannel: string;
  notifyOk: boolean;
};

type Feed = {
  enabled: boolean;
  thresholdMinutes: number;
  startAt: string | null;
  shopOpen: boolean;
  clocks: JobClock[];
  checkins: Checkin[];
  tvKey?: string;
};

export function FloorView() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/floor", { cache: "no-store" });
      if (res.ok) setFeed(await res.json());
    } catch {
      // keep the last picture
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates happen after the fetch resolves
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  if (!feed) {
    return (
      <div className="py-16 text-center">
        <Spinner className="text-brand-600" />
      </div>
    );
  }

  const over = feed.clocks.filter((c) => c.level === "over").length;
  const waiting = feed.clocks.filter((c) => c.pending).length;

  return (
    <div className="space-y-5">
      {!feed.enabled && (
        <Card className="p-5 border-amber-300 bg-amber-50">
          <p className="font-bold text-amber-900">The job clock is switched off</p>
          <p className="text-[13px] text-amber-800 mt-1">
            Turn it on in <Link href="/admin/settings" className="underline font-semibold">Settings → Job clock</Link>. Nobody is
            asked anything while it is off.
          </p>
        </Card>
      )}

      {feed.tvKey && (
        <a
          href={`/tv?key=${encodeURIComponent(feed.tvKey)}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-2xl bg-ink-950 text-white px-5 py-4 hover:bg-ink-900 transition-colors"
        >
          <MonitorPlay className="w-6 h-6 text-brand-300 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Open the shop TV board</span>
            <span className="block text-[13px] text-ink-300">
              Full screen, live, no sign-in on the TV. Open it on the TV&apos;s browser and press Full screen.
            </span>
          </span>
        </a>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Jobs on the clock" value={feed.clocks.length} />
        <Tile label="Over the limit" value={over} tone={over ? "bad" : "good"} />
        <Tile label="Waiting for an answer" value={waiting} tone={waiting ? "warn" : "good"} />
        <Tile
          label="Shop"
          value={feed.shopOpen ? "Open" : "Closed"}
          hint={feed.shopOpen ? `Asks after ${formatDuration(feed.thresholdMinutes)}` : "Clocks are paused"}
          icon={feed.shopOpen ? Radio : PauseCircle}
        />
      </div>

      {feed.clocks.length === 0 ? (
        <div className="rounded-2xl bg-ink-950 text-white px-5 py-6 flex items-center gap-3">
          <CircleCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="font-semibold">No job is on the clock right now.</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-3">
          {feed.clocks.map((c) => (
            <ClockCard key={c.entryId} clock={c} shopOpen={feed.shopOpen} showOwner />
          ))}
        </div>
      )}

      <Card className="p-5">
        <h2 className="font-bold flex items-center gap-2">
          <AlarmClock className="w-4.5 h-4.5 text-ink-400" /> Questions and answers
        </h2>
        <p className="text-[13px] text-ink-500 mt-0.5 mb-4">
          Every time the clock asked someone why a job was not done, and what they said.
        </p>
        <div className="divide-y divide-ink-100 -mx-5">
          {feed.checkins.map((c) => (
            <Link key={c.id} href={`/admin/entries/${c.entryId}`} className="flex items-start gap-3 px-5 py-3 hover:bg-ink-50">
              <span
                className={cn(
                  "mt-1.5 w-2.5 h-2.5 rounded-full shrink-0",
                  c.answeredAt ? "bg-emerald-500" : c.closed ? "bg-ink-300" : "bg-rose-500"
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-900">
                  {c.userName} · order #{c.jobNumber}
                  <span className="font-normal text-ink-500"> · {formatDuration(c.shiftMinutes)} on the clock</span>
                </span>
                <span className="block text-[13px] text-ink-700">
                  {c.answeredAt
                    ? `${c.reasonLabel}${c.note ? ` — ${c.note}` : ""}${c.movedOnHold ? " · moved to On hold" : ""}`
                    : c.closed
                      ? "Job left Ongoing before an answer"
                      : c.escalated
                        ? "No answer yet — you were told"
                        : "Waiting for an answer"}
                </span>
                <span className="block text-[11px] text-ink-400 mt-0.5">
                  Asked {formatDateTime(c.askedAt)}
                  {c.notifyChannel && c.notifyChannel !== "none"
                    ? ` · ${c.notifyChannel === "whatsapp" ? "WhatsApp" : "text"} ${c.notifyOk ? "sent" : "failed"}`
                    : " · on screen only"}
                </span>
              </span>
            </Link>
          ))}
          {feed.checkins.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-ink-400">Nothing asked yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "good" | "warn" | "bad";
  icon?: typeof Radio;
}) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-2xl font-bold tabular-nums",
          tone === "bad" ? "text-rose-600" : tone === "warn" ? "text-amber-600" : tone === "good" ? "text-emerald-600" : "text-ink-900"
        )}
      >
        {value}
      </p>
      {hint && <p className="text-[12px] text-ink-500 mt-0.5">{hint}</p>}
    </Card>
  );
}
