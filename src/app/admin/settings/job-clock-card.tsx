"use client";

import { AlarmClock } from "lucide-react";
import { Button, Card, Field, Input, Toggle } from "@/components/ui";
import { formatDuration } from "@/lib/job-clock-shared";

/**
 * The job clock and the WhatsApp number it talks through. The clock counts shop
 * hours from the schedule above; nothing here has its own idea of opening times.
 */
export function JobClockCard({
  str,
  num,
  bool,
  set,
}: {
  str: (k: string) => string;
  num: (k: string) => number;
  bool: (k: string) => boolean;
  set: (key: string, value: unknown) => void;
}) {
  const startAt = str("jobClockStartAt");
  const startLabel = startAt && !isNaN(new Date(startAt).getTime()) ? new Date(startAt).toLocaleString("en-US") : "";
  const limit = num("jobClockThresholdMinutes") || 150;

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
          <AlarmClock className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-bold text-ink-900">Job clock</h2>
          <p className="text-[13px] text-ink-500">
            Starts when a job is set to Ongoing and counts shop hours only. After the limit, the technician who took the
            job is asked why it is not done, and you get the answer.
          </p>
        </div>
      </div>

      <Toggle
        checked={bool("jobClockEnabled")}
        onChange={(v) => {
          set("jobClockEnabled", v);
          // Switching it on starts from this moment, so jobs that were already open do not all alert at once.
          if (v && !startAt) set("jobClockStartAt", new Date().toISOString());
        }}
        label="Job clock on"
      />

      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="Ask after (shop minutes)" hint={`Now: ${formatDuration(limit)} on the clock`}>
          <Input
            value={String(num("jobClockThresholdMinutes") || "")}
            onChange={(e) => set("jobClockThresholdMinutes", parseInt(e.target.value) || 0)}
            inputMode="numeric"
            placeholder="150"
            className="h-10"
          />
        </Field>
        <Field label="Tell me if nobody answers after (shop minutes)">
          <Input
            value={String(num("jobClockEscalateMinutes") || "")}
            onChange={(e) => set("jobClockEscalateMinutes", parseInt(e.target.value) || 0)}
            inputMode="numeric"
            placeholder="30"
            className="h-10"
          />
        </Field>
        <Field label="Manager's phone for updates" hint="WhatsApp when it is on, a text otherwise">
          <Input
            value={str("jobClockNotifyPhone")}
            onChange={(e) => set("jobClockNotifyPhone", e.target.value)}
            inputMode="tel"
            placeholder="+1 813 555 0100"
            className="h-10"
          />
        </Field>
        <Field label="Manager's email for updates" hint="Leave empty for none">
          <Input
            value={str("jobClockNotifyEmail")}
            onChange={(e) => set("jobClockNotifyEmail", e.target.value)}
            inputMode="email"
            className="h-10"
          />
        </Field>
      </div>

      <div className="mt-4 flex items-center gap-3 flex-wrap rounded-xl bg-ink-50 border border-ink-200 px-4 py-3">
        <p className="text-[13px] text-ink-700 min-w-0 flex-1">
          {startLabel
            ? `Only jobs set to Ongoing after ${startLabel} have a clock.`
            : "Every Ongoing job has a clock, however old."}{" "}
          Technician phone numbers are on each profile in Team.
        </p>
        <Button size="sm" variant="outline" onClick={() => set("jobClockStartAt", new Date().toISOString())}>
          Start from now
        </Button>
      </div>

      <div className="mt-5 pt-5 border-t border-ink-100">
        <h3 className="font-bold text-ink-900">WhatsApp</h3>
        <p className="text-[13px] text-ink-500 mt-0.5 mb-3">
          Uses the Twilio account above. The number has to be registered as a WhatsApp sender, and a message the shop
          starts needs a template Meta approved.
        </p>
        <Toggle checked={bool("whatsappEnabled")} onChange={(v) => set("whatsappEnabled", v)} label="Send team messages by WhatsApp" />
        <div className="grid sm:grid-cols-3 gap-4 mt-4">
          <Field label="WhatsApp sender number">
            <Input
              value={str("whatsappFrom")}
              onChange={(e) => set("whatsappFrom", e.target.value)}
              inputMode="tel"
              placeholder="+1 813 555 0100"
              className="h-10"
            />
          </Field>
          <Field label="Template: question to technician" hint="Twilio Content SID (HX…)">
            <Input
              value={str("whatsappCheckinTemplateSid")}
              onChange={(e) => set("whatsappCheckinTemplateSid", e.target.value.trim())}
              placeholder="HX…"
              className="h-10 font-mono"
            />
          </Field>
          <Field label="Template: update to manager" hint="Twilio Content SID (HX…)">
            <Input
              value={str("whatsappManagerTemplateSid")}
              onChange={(e) => set("whatsappManagerTemplateSid", e.target.value.trim())}
              placeholder="HX…"
              className="h-10 font-mono"
            />
          </Field>
        </div>
      </div>
    </Card>
  );
}
