"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Field, Input, Select, Toggle } from "@/components/ui";
import type { BonusBuild } from "@/lib/bonus";

type Cause = { key: string; label: string; techFault: boolean };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });

/** The jobs behind one technician's total, each with a way to record that it came back. */
export function BonusBuilds({ builds, causes }: { builds: BonusBuild[]; causes: Cause[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(null);
  const [cause, setCause] = useState("tech_error");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (entryId: number) => {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId, cause, note }),
    });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error || "Could not save.");
    setOpen(null);
    setNote("");
    router.refresh();
  };
  const undo = async (entryId: number) => {
    setBusy(true);
    await fetch(`/api/admin/returns?entryId=${entryId}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  };

  return (
    <ul className="divide-y divide-ink-100">
      {builds.map((b) => (
        <li key={b.entryId} className="px-5 py-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span
              className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                b.online ? "bg-brand-50 text-brand-700" : "bg-ink-100 text-ink-600"
              }`}
            >
              {b.online ? "Online" : "Shop"}
            </span>
            <Link href={`/admin/entries/${b.entryId}`} className="font-semibold text-ink-900 hover:underline">
              #{b.jobNumber}
            </Link>
            <span className="text-sm text-ink-600 min-w-0 flex-1 truncate">
              {[b.vehicle, b.customer].filter(Boolean).join(" · ")}
            </span>
            <span className="text-[12px] text-ink-400">{when(b.completedAt)}</span>
            <span className={`w-14 text-right font-bold ${b.amount ? "text-emerald-600" : "text-ink-300"}`}>
              {b.amount ? `$${b.amount}` : "—"}
            </span>
            {b.photosMissing && (
              <span className="text-[12px] font-semibold text-amber-700">
                {b.photos ? `${b.photos} photo${b.photos === 1 ? "" : "s"}, needs more` : "No build photos"}
              </span>
            )}
            {b.returned ? (
              <button type="button" disabled={busy} onClick={() => undo(b.entryId)} className="text-[12px] font-semibold text-ink-500 hover:text-ink-900 underline">
                Undo return
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(open === b.entryId ? null : b.entryId)}
                className="text-[12px] font-semibold text-ink-500 hover:text-ink-900 underline"
              >
                It came back
              </button>
            )}
          </div>
          {b.returned && (
            <p className={`mt-1 text-[13px] ${b.returned.techFault ? "text-rose-600" : "text-ink-500"}`}>
              Returned: {b.returned.label}
              {b.returned.note ? ` — ${b.returned.note}` : ""}
              {b.returned.techFault ? " · bonus taken out" : " · bonus kept"}
            </p>
          )}
          {open === b.entryId && (
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end rounded-md bg-ink-50 p-3">
              <Field label="Why did it come back?">
                <Select value={cause} onChange={(e) => setCause(e.target.value)}>
                  {causes.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Note (optional)">
                <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </Field>
              <Button type="button" disabled={busy} onClick={() => save(b.entryId)}>
                Save
              </Button>
              {error && <p className="text-sm text-rose-600 sm:col-span-3">{error}</p>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function BonusSettings({ amount, visible, startKey, photosMin }: { amount: number; visible: boolean; startKey: string; photosMin: number }) {
  const router = useRouter();
  const [a, setA] = useState(String(amount));
  const [v, setV] = useState(visible);
  const [s, setS] = useState(startKey);
  const [p, setP] = useState(String(photosMin));
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");

  const save = async () => {
    setState("saving");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bonusPerOnlineBuild: Math.max(0, Number(a) || 0), bonusVisibleToTechs: v, bonusStartDate: s, bonusPhotosMin: Math.max(0, Math.min(12, Math.round(Number(p) || 0))) }),
    });
    setState(res.ok ? "saved" : "error");
    if (res.ok) router.refresh();
  };

  return (
    <Card className="p-5 space-y-4">
      <h2 className="text-lg font-bold">Bonus rules</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bonus for each online order built ($)">
          <Input type="number" min={0} step={1} value={a} onChange={(e) => setA(e.target.value)} />
        </Field>
        <Field label="Start counting on (empty counts everything)">
          <Input type="date" value={s} onChange={(e) => setS(e.target.value)} />
        </Field>
        <Field label="Photos of the finished build a job needs (0 asks for none)">
          <Input type="number" min={0} max={12} step={1} value={p} onChange={(e) => setP(e.target.value)} />
        </Field>
      </div>
      <Toggle checked={v} onChange={setV} label="Technicians can see their own bonus" />
      <div className="flex items-center gap-3">
        <Button type="button" onClick={save} disabled={state === "saving"}>
          Save rules
        </Button>
        {state === "saved" && <span className="text-sm text-emerald-600">Saved.</span>}
        {state === "error" && <span className="text-sm text-rose-600">Could not save.</span>}
      </div>
    </Card>
  );
}
