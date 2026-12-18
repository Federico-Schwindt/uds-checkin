"use client";

import { useState } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { Button, Card, Field, Input, Toggle } from "@/components/ui";

type Props = {
  str: (k: string) => string;
  num: (k: string) => number;
  bool: (k: string) => boolean;
  set: (key: string, value: unknown) => void;
};

/** The technicians' assistant: on/off, its Claude key, and what it may cost per person per day. */
import { ASSISTANT_MODELS, DEFAULT_ASSISTANT_MODEL } from "@/lib/assistant-models";

export function AssistantCard({ str, num, bool, set }: Props) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-10 h-10 rounded-md bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-bold text-ink-900">Assistant</h2>
          <p className="text-[13px] text-ink-500">
            Answers driveshaft questions from the shop&apos;s own guides and u-joint chart, shows measuring drawings, makes
            Excel files, and reads the shop&apos;s numbers: the whole shop for the admin, their own builds for a technician.
            Questions and the records it reads are sent to Anthropic to be answered. The Monday report uses the same key.
          </p>
        </div>
      </div>
      <Toggle checked={bool("assistantEnabled")} onChange={(v) => set("assistantEnabled", v)} label="Assistant on" />
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="Claude API key" hint="From console.anthropic.com. Stored here, never shown again.">
          <Input
            type="password"
            autoComplete="off"
            value={str("anthropicApiKey")}
            onChange={(e) => set("anthropicApiKey", e.target.value)}
            placeholder="sk-ant-…"
            className="h-10"
          />
        </Field>
        <Field label="Questions per person per day">
          <Input
            value={String(num("assistantDailyLimit") || "")}
            onChange={(e) => set("assistantDailyLimit", parseInt(e.target.value) || 0)}
            inputMode="numeric"
            placeholder="40"
            className="h-10"
          />
        </Field>
      </div>
      <div className="mt-4">
        <Field label="Model" hint={ASSISTANT_MODELS.find((m) => m.id === (str("assistantModel") || DEFAULT_ASSISTANT_MODEL))?.note}>
          <select
            value={str("assistantModel") || DEFAULT_ASSISTANT_MODEL}
            onChange={(e) => set("assistantModel", e.target.value)}
            className="h-10 w-full sm:w-72 rounded-md border border-ink-300 bg-white px-3 text-[15px] outline-none focus:border-brand-500"
          >
            {ASSISTANT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-4">
        <Toggle
          checked={bool("assistantWebSearch")}
          onChange={(v) => set("assistantWebSearch", v)}
          label="May search the web (driveshaft topics only)"
        />
      </div>
    </Card>
  );
}

/** One shared password a device gives before it sees the staff list. Saved on its own, not with the rest of the page. */
export function ShopPasswordCard({ isSet }: { isSet: boolean }) {
  const [on, setOn] = useState(isSet);
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (value: string) => {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/shop-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: value }),
    });
    setBusy(false);
    const data = (await res.json().catch(() => ({}))) as { error?: string; set?: boolean };
    if (!res.ok) return setMsg({ ok: false, text: data.error || "Could not save." });
    setOn(!!data.set);
    setPassword("");
    setMsg({ ok: true, text: data.set ? "Shop password saved. Every device will be asked for it once." : "Shop password removed." });
  };

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3 mb-4">
        <span className="w-10 h-10 rounded-md bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
          <KeyRound className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-bold text-ink-900">Shop password</h2>
          <p className="text-[13px] text-ink-500">
            A shared password asked before the sign-in screen, so nobody outside the shop even sees who works here. Each
            device is asked once every 30 days, and again when you change it. {on ? "It is set now." : "None is set now."}
          </p>
        </div>
      </div>
      <div className="flex items-end gap-3 flex-wrap">
        <div className="min-w-[14rem] flex-1">
          <Field label={on ? "New shop password" : "Shop password"}>
            <Input type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
          </Field>
        </div>
        <Button type="button" disabled={busy || password.length < 4} onClick={() => save(password)}>
          {on ? "Change" : "Set password"}
        </Button>
        {on && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => save("")}>
            Remove
          </Button>
        )}
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-600" : "text-rose-600"}`}>{msg.text}</p>}
    </Card>
  );
}
