"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Toggle } from "@/components/ui";

export function ReportControls({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const toggle = async (v: boolean) => {
    setOn(v);
    await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reportsEnabled: v }) });
    router.refresh();
  };
  const build = async (kind: string) => {
    setBusy(kind);
    setError("");
    const res = await fetch("/api/admin/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }) });
    setBusy("");
    if (!res.ok) setError("Could not build that report.");
    router.refresh();
  };

  return (
    <Card className="p-5 space-y-4">
      <Toggle checked={on} onChange={toggle} label="Send the reports automatically" />
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-ink-600">Preview one now (it is filed below, not sent):</span>
        {[
          ["open", "Morning brief"],
          ["close", "End of day"],
          ["weekly", "Weekly report"],
        ].map(([k, label]) => (
          <Button key={k} type="button" variant="secondary" disabled={!!busy} onClick={() => build(k)}>
            {busy === k ? "Building…" : label}
          </Button>
        ))}
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
    </Card>
  );
}
