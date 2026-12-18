import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { cookies } from "next/headers";
import { SignIn } from "./sign-in";
import { Gate } from "./gate";
import { getSettings } from "@/lib/settings";
import { GATE_COOKIE, gatePassed } from "@/lib/gate";

export const metadata = { title: "Sign in | UDS Check-In" };
// Never prerendered or cached: a stale copy of this page after a deploy is
// exactly what leaves someone staring at a sign-in screen that does nothing.
export const dynamic = "force-dynamic";

export default async function LockPage() {
  const passed = gatePassed(await getSettings(), (await cookies()).get(GATE_COOKIE)?.value);
  return (
    <main className="min-h-dvh flex items-center justify-center bg-[#060a13] px-4 py-8 relative overflow-hidden">
      {/* brand accent glows */}
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_50%_at_15%_-10%,rgba(47,107,255,.35),transparent_65%),radial-gradient(50%_45%_at_100%_110%,rgba(139,92,246,.22),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(255,255,255,.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.04)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(180deg,#000,transparent_80%)]" />
      

      <div className="relative w-full max-w-sm animate-fade-up">
        <div className="bg-white rounded-3xl shadow-[0_30px_80px_-20px_rgba(47,107,255,.45)] ring-1 ring-white/10 p-7 sm:p-8">
          <div className="text-center mb-6">
            <Logo className="h-10 sm:h-11 mx-auto mb-5" />
            <h1 className="text-lg font-bold tracking-tight text-ink-900">Shop Workstation</h1>
            <p className="text-ink-500 mt-1 text-sm">{passed ? "Choose your profile to sign in" : "Enter the shop password to continue"}</p>
          </div>
          {passed ? (
            <Suspense>
              <SignIn />
            </Suspense>
          ) : (
            <Gate />
          )}
        </div>
        <p className="text-center text-xs text-slate-400 mt-5">Universal Driveshafts · Odessa, Florida · Staff access only</p>
      </div>
    </main>
  );
}
