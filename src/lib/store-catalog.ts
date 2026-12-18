import { createHmac } from "node:crypto";

/**
 * The store's catalog, for the assistant: look a part up, and for the
 * administrator change a price, a stock count or a measurement. One signed
 * POST to the store (App\Http\Controllers\WorkstationCatalogController), the
 * same signature the store uses when it calls this station.
 *
 * The store accepts only the live station's INTEGRATION_SECRET, so a staging
 * copy of the station cannot reach the catalog at all.
 */
const PATH = "/integrations/workstation/catalog";

export type StoreChange = { field: string; from: string; to: string };
export type StoreSet = { regular_price?: number; stock?: number; measurements?: Record<string, string> };

export function storeConfigured(): boolean {
  return (process.env.STORE_API_SECRET || process.env.INTEGRATION_SECRET || "").length >= 32;
}

export async function storeCall(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const secret = process.env.STORE_API_SECRET || process.env.INTEGRATION_SECRET || "";
  if (secret.length < 32) return { ok: false, status: 503, data: { error: "The store connection is not set up on this station." } };
  const base = (process.env.STORE_API_URL || "https://universaldriveshafts.com").replace(/\/+$/, "");
  const raw = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000).toString();
  const signature = "sha256=" + createHmac("sha256", secret).update(`${ts}.POST.${PATH}.${raw}`).digest("hex");
  try {
    const res = await fetch(base + PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-UDS-Timestamp": ts, "X-UDS-Signature": signature },
      body: raw,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const data = ((await res.json().catch(() => null)) || {}) as Record<string, unknown>;
    if (res.status === 401) return { ok: false, status: 401, data: { error: "The store did not accept this station. Only the live workstation is connected to the catalog." } };
    return { ok: res.ok, status: res.status, data: res.ok ? data : { error: String(data.error || "The store could not do that.") } };
  } catch {
    return { ok: false, status: 502, data: { error: "The store did not answer. Try again in a minute." } };
  }
}
