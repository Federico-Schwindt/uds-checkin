"use client";

import { useCallback, useEffect, useState } from "react";
import { ScanFace, X } from "lucide-react";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startRegistration } from "@simplewebauthn/browser";

type Key = { id: number; device: string; createdAt: string; lastUsedAt: string | null };
const DONE = "uds-faceid-on";
const LATER = "uds-faceid-later";

/** What this device calls its own unlock, so the button says what the person will see. */
export function unlockName(): string {
  if (typeof navigator === "undefined") return "Face ID";
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "Face ID";
  if (/Android/.test(ua)) return "fingerprint or face unlock";
  if (/Macintosh/.test(ua)) return "Touch ID";
  if (/Windows/.test(ua)) return "Windows Hello";
  return "Face ID or fingerprint";
}

/**
 * Lets the signed-in person turn on Face ID / fingerprint sign-in for the device in their hand,
 * and take devices off again. Shows nothing on a device that has no such unlock.
 */
export function FaceIdSetup({ promptOnly = false, className }: { promptOnly?: boolean; className?: string }) {
  const [can, setCan] = useState(false);
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [here, setHere] = useState(false);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [name, setName] = useState("Face ID");

  const load = useCallback(async () => {
    const res = await fetch("/api/auth/passkey", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setKeys((await res.json()).passkeys || []);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!browserSupportsWebAuthn() || !(await platformAuthenticatorIsAvailable().catch(() => false))) return;
      if (!alive) return;
      setCan(true);
      setName(unlockName());
      setHere(window.localStorage.getItem(DONE) === "1");
      setLater(window.localStorage.getItem(LATER) === "1");
      load();
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const turnOn = async () => {
    setBusy(true);
    setNote("");
    try {
      const options = await (await fetch("/api/auth/passkey/register", { cache: "no-store" })).json();
      if (options.error) throw new Error(options.error);
      const answer = await startRegistration({ optionsJSON: options });
      const res = await fetch("/api/auth/passkey/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(answer) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "This device could not be set up.");
      window.localStorage.setItem(DONE, "1");
      setHere(true);
      setNote(`Done. Next time, tap "Sign in with ${name}".`);
      load();
    } catch (e) {
      const err = e as { name?: string; message?: string };
      if (err.name === "InvalidStateError") {
        window.localStorage.setItem(DONE, "1");
        setHere(true);
        setNote("This device is already set up.");
      } else if (err.name !== "NotAllowedError" && err.name !== "AbortError") {
        setNote(err.message || "This device could not be set up. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: number) => {
    setBusy(true);
    await fetch(`/api/auth/passkey?id=${id}`, { method: "DELETE" }).catch(() => null);
    if ((keys || []).length <= 1) window.localStorage.removeItem(DONE);
    setHere(false);
    await load();
    setBusy(false);
  };

  if (!can || !keys) return null;
  if (!here && later && keys.length === 0) return null;
  // on a busy screen it is only an offer: once this device is set up (and said so), it steps aside
  if (promptOnly && here && !note) return null;
  return (
    <div className={`rounded-md border border-ink-200 bg-white px-5 py-4 ${className || ""}`}>
      <div className="flex items-start gap-3">
        <ScanFace className="w-7 h-7 text-brand-600 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink-900">{here ? `${name} sign-in is on for this device` : `Sign in with ${name}`}</p>
          <p className="text-[13.5px] text-ink-600">
            {here ? "Your password still works too." : `Skip typing your password on this device. Your password keeps working.`}
          </p>
          {!here && (
            <button type="button" disabled={busy} onClick={turnOn} className="mt-3 h-10 px-4 rounded-md bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-50">
              {busy ? "Waiting for your device…" : `Turn on ${name}`}
            </button>
          )}
          {note && <p className="mt-2 text-[13.5px] text-ink-700">{note}</p>}
          {keys.length > 0 && (
            <ul className="mt-3 border-t border-ink-100 text-[13.5px]">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center gap-3 py-1.5 border-b border-ink-100">
                  <span className="font-semibold">{k.device || "Device"}</span>
                  <span className="text-ink-500">
                    added {new Date(k.createdAt).toLocaleDateString()}
                    {k.lastUsedAt ? `, last used ${new Date(k.lastUsedAt).toLocaleDateString()}` : ""}
                  </span>
                  <button type="button" disabled={busy} onClick={() => remove(k.id)} className="ml-auto text-ink-500 hover:text-rose-600 underline">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {!here && keys.length === 0 && (
          <button
            type="button"
            aria-label="Not now"
            onClick={() => {
              window.localStorage.setItem(LATER, "1");
              setLater(true);
            }}
            className="text-ink-400 hover:text-ink-700"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
