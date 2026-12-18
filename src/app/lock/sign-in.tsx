"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LogIn, RotateCcw, ScanFace, Share, ShieldCheck, Wrench } from "lucide-react";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication } from "@simplewebauthn/browser";
import { unlockName } from "@/components/face-id-setup";
import { Spinner } from "@/components/ui";
import { PIN_MAX } from "@/lib/password-rules";
import { cn } from "@/lib/utils";

type Profile = {
  name: string;
  username: string;
  role: string;
  title: string;
  canSignIn: boolean;
};

type Shop = {
  open: boolean;
  signInAllowed: boolean;
  reason: string;
  schedule: string[];
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [manual, setManual] = useState(false);
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [show, setShow] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);

  const loadProfiles = useCallback(async () => {
    setLoadFailed(false);
    try {
      const res = await fetch("/api/auth/profiles", { cache: "no-store" });
      // The shop password was changed or has expired on this device: go back to asking for it.
      if (res.status === 401) return window.location.reload();
      if (!res.ok) throw new Error(String(res.status));
      const j = await res.json();
      setProfiles(j.profiles || []);
      setShop(j.shop || null);
    } catch {
      // Say so rather than showing an empty picker that looks broken.
      setProfiles([]);
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates happen after the fetch resolves
    loadProfiles();
  }, [loadProfiles]);

  const pick = (p: Profile) => {
    setSelected(p);
    setUsername(p.username);
    setPin("");
    setError("");
  };

  const back = () => {
    setSelected(null);
    setManual(false);
    setUsername("");
    setPin("");
    setError("");
  };

  const submit = useCallback(
    async (value: string) => {
      if (busy || !username || !value) return;
      setBusy(true);
      setError("");
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password: value }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const next = params.get("next") || data.redirect || "/";
          router.replace(next.startsWith("/") ? next : "/");
          router.refresh();
          return;
        }
        setError(data.error || "Incorrect password");
        setPin("");
        setShake(true);
        setTimeout(() => setShake(false), 450);
      } catch {
        setError("Connection error. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [busy, params, router, username]
  );

  // Face ID / fingerprint: offered on a device that has one. The password stays below it.
  const [faceId, setFaceId] = useState("");
  const [installHint, setInstallHint] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const ok = browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable().catch(() => false));
      if (alive && ok) setFaceId(unlockName());
    })();
    // iPhone has no install button of its own: say how, once, when this is Safari and not the installed app.
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device is only known after mount
    setInstallHint(ios && !installed && window.localStorage.getItem("uds-install-hint") !== "0");
    return () => {
      alive = false;
    };
  }, []);

  const withFaceId = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const options = await (await fetch("/api/auth/passkey/login", { cache: "no-store" })).json();
      if (options.error) throw new Error(options.error);
      const answer = await startAuthentication({ optionsJSON: options });
      const res = await fetch("/api/auth/passkey/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(answer) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "That did not work. Use your password.");
      window.localStorage.setItem("uds-faceid-on", "1");
      const next = params.get("next") || data.redirect || "/";
      router.replace(next.startsWith("/") ? next : "/");
      router.refresh();
    } catch (e) {
      const err = e as { name?: string; message?: string };
      // closing the Face ID sheet is not an error
      if (err.name !== "NotAllowedError" && err.name !== "AbortError") setError(err.message || "That did not work. Use your password.");
      else setError(`No ${faceId} sign-in was used. If this device is not set up yet, sign in with your password and turn it on.`);
    } finally {
      setBusy(false);
    }
  };

  if (profiles === null) {
    return (
      <div className="py-14 text-center">
        <Spinner className="text-brand-600" />
      </div>
    );
  }

  /* ---------- step 2: password ---------- */
  if (selected || manual) {
    const locked = selected ? !selected.canSignIn : false;
    return (
      <div className="animate-fade-up">
        <button
          type="button"
          onClick={back}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink-800 mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> All profiles
        </button>

        {selected && (
          <div className="flex items-center gap-3 mb-5">
            <Avatar name={selected.name} role={selected.role} />
            <div className="min-w-0">
              <p className="font-bold text-ink-900 leading-tight truncate">{selected.name}</p>
              <p className="text-[13px] text-ink-500 truncate">{selected.title || roleLabel(selected.role)}</p>
            </div>
          </div>
        )}

        {manual && (
          <label className="block mb-4">
            <span className="text-[13px] font-semibold text-ink-700">Username</span>
            <input
              ref={usernameRef}
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="e.g. dani.ortega"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="mt-1.5 w-full h-12 px-3.5 rounded-md border border-ink-300 bg-white text-[15px] placeholder:text-ink-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25"
            />
          </label>
        )}

        {manual && !username ? (
          <p className="text-center text-[13px] font-semibold text-ink-600 mb-3">Type your username first</p>
        ) : locked && shop ? (
          <p className="rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[13px] px-3.5 py-2.5">
            {shop.reason || "Sign-in is closed outside working hours."}
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(pin);
            }}
            className="space-y-3"
          >
            <label className="block">
              <span className="text-[13px] font-semibold text-ink-700">Password</span>
              <span className={cn("relative mt-1.5 block", shake && "animate-shake")}>
                <input
                  type={show ? "text" : "password"}
                  autoFocus={!manual}
                  value={pin}
                  onChange={(e) => {
                    setError("");
                    setPin(e.target.value.slice(0, PIN_MAX));
                  }}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={busy}
                  placeholder="Enter your password"
                  className="w-full h-14 pl-4 pr-12 rounded-md border border-ink-300 bg-white text-[17px] placeholder:text-ink-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center rounded-lg text-ink-500 hover:text-ink-800 hover:bg-ink-100"
                >
                  {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </span>
            </label>

            <p className={cn("text-center text-sm min-h-5", error ? "text-brand-600 font-medium" : "text-transparent")}>
              {error || "."}
            </p>

            <button
              type="submit"
              disabled={busy || !pin || !username}
              className={cn(
                "w-full h-14 rounded-lg text-lg font-semibold transition-all select-none",
                "bg-brand-600 text-white active:scale-95 hover:bg-brand-700",
                "disabled:opacity-40 disabled:active:scale-100 inline-flex items-center justify-center gap-2"
              )}
            >
              {busy ? <Spinner className="w-5 h-5" /> : <LogIn className="w-5 h-5" />} Sign in
            </button>
          </form>
        )}
      </div>
    );
  }

  /* ---------- step 1: pick a profile ---------- */
  return (
    <div className="animate-fade-up">
      {shop && (
        <div
          className={cn(
            "mb-5 flex items-center gap-2 rounded-md px-3.5 py-2.5 text-[13px] font-medium border",
            shop.open
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-ink-100 border-ink-200 text-ink-600"
          )}
        >
          <span className={cn("w-2 h-2 rounded-full", shop.open ? "bg-emerald-500" : "bg-ink-400")} />
          {shop.open ? "Shop is open" : "Shop is closed"}
          <span className="ml-auto text-ink-500 font-normal">{shop.schedule[0]}</span>
        </div>
      )}

      {faceId && (
        <div className="mb-4">
          <button
            type="button"
            onClick={withFaceId}
            disabled={busy}
            className="w-full h-13 py-3.5 rounded-md bg-brand-600 text-white font-semibold flex items-center justify-center gap-2.5 hover:bg-brand-700 disabled:opacity-60"
          >
            <ScanFace className="w-5 h-5" /> Sign in with {faceId}
          </button>
          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
          <p className="mt-3 text-[13px] text-ink-500">Or choose your profile and type your password:</p>
        </div>
      )}

      <div className="space-y-2">
        {profiles.map((p) => (
          <button
            key={p.username}
            onClick={() => pick(p)}
            className={cn(
              "w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-all active:scale-[0.99]",
              p.canSignIn
                ? "border-ink-200 bg-white hover:border-brand-400 hover:shadow-card"
                : "border-ink-200 bg-ink-50"
            )}
          >
            <Avatar name={p.name} role={p.role} muted={!p.canSignIn} />
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-ink-900 leading-tight truncate">{p.name}</span>
              <span className="block text-[13px] text-ink-500 truncate">{p.title || roleLabel(p.role)}</span>
            </span>
            {!p.canSignIn && (
              <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 shrink-0">
                Off shift
              </span>
            )}
          </button>
        ))}
        {profiles.length === 0 &&
          (loadFailed ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3.5 text-center">
              <p className="text-[13px] font-semibold text-amber-900">Could not reach the station.</p>
              <p className="text-[13px] text-amber-800 mt-0.5">
                Check the connection, then try again — or sign in with a username below.
              </p>
              <button
                onClick={loadProfiles}
                className="mt-2.5 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white border border-amber-300 text-[13px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Try again
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-ink-500 py-6">
              No staff profiles found. Sign in with a username below.
            </p>
          ))}
      </div>

      <button
        onClick={() => {
          setManual(true);
          setUsername("");
        }}
        className="mt-4 w-full text-center text-[13px] font-semibold text-brand-700 hover:text-brand-800"
      >
        Sign in with a username instead
      </button>

      {installHint && (
        <div className="mt-5 rounded-md border border-ink-200 bg-ink-50 px-4 py-3 text-[13.5px] text-ink-700 flex items-start gap-3">
          <Share className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
          <p className="flex-1">
            Put the workstation on your iPhone: tap <span className="font-semibold">Share</span>, then <span className="font-semibold">Add to Home Screen</span>. It opens full screen like an app.
          </p>
          <button
            type="button"
            className="text-ink-500 underline shrink-0"
            onClick={() => {
              window.localStorage.setItem("uds-install-hint", "0");
              setInstallHint(false);
            }}
          >
            Hide
          </button>
        </div>
      )}

      {shop && shop.schedule.length > 0 && (
        <div className="mt-6 pt-4 border-t border-ink-100">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1.5">Working hours</p>
          <ul className="text-[13px] text-ink-600 space-y-0.5">
            {shop.schedule.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function roleLabel(role: string): string {
  return role === "admin" ? "Administrator" : "Technician";
}

function Avatar({ name, role, muted }: { name: string; role: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "w-11 h-11 shrink-0 rounded-md flex items-center justify-center font-bold text-sm relative",
        muted ? "bg-ink-200 text-ink-500" : role === "admin" ? "bg-ink-900 text-white" : "bg-brand-600 text-white"
      )}
    >
      {initials(name)}
      <span
        className={cn(
          "absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center",
          role === "admin" ? "bg-ink-700" : "bg-brand-500"
        )}
      >
        {role === "admin" ? (
          <ShieldCheck className="w-3 h-3 text-white" />
        ) : (
          <Wrench className="w-3 h-3 text-white" />
        )}
      </span>
    </span>
  );
}
