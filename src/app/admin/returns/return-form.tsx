"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, Input, Select } from "@/components/ui";

/** Record a return by job number. */
export function ReturnForm({ causes }: { causes: Array<{ key: string; label: string }> }) {
  const router = useRouter();
  const [job, setJob] = useState("");
  const [cause, setCause] = useState(causes[0]?.key || "other");
  const [rma, setRma] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    if (!job.trim()) return setMsg({ ok: false, text: "Type the job number." });
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobNumber: job, cause, rmaNumber: rma, note }),
    });
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: (await res.json().catch(() => ({}))).error || "Could not save." });
    setMsg({ ok: true, text: `Return recorded for job ${job}.` });
    setJob("");
    setRma("");
    setNote("");
    router.refresh();
  };

  return (
    <Card className="p-5 space-y-4">
      <h2 className="text-lg font-bold">Record a return</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Job number">
          <Input value={job} onChange={(e) => setJob(e.target.value)} placeholder="e.g. 10452" />
        </Field>
        <Field label="Why did it come back?">
          <Select value={cause} onChange={(e) => setCause(e.target.value)}>
            {causes.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="RMA number (optional)">
          <Input value={rma} onChange={(e) => setRma(e.target.value)} />
        </Field>
        <Field label="Note (optional)">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="button" onClick={save} disabled={busy}>
          Record return
        </Button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-600" : "text-rose-600"}`}>{msg.text}</span>}
      </div>
    </Card>
  );
}
