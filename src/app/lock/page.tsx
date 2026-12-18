import { Suspense } from "react";
import { cookies } from "next/headers";
import { Logo } from "@/components/logo";
import { SignIn } from "./sign-in";
import { Gate } from "./gate";
import { getSettings } from "@/lib/settings";
import { GATE_COOKIE, gatePassed } from "@/lib/gate";
import { describeWorkHours, normalizeWorkHours } from "@/lib/work-hours";

export const metadata = { title: "Sign in | UDS Workstation" };
// Never prerendered or cached: a stale copy of this page after a deploy is
// exactly what leaves someone staring at a sign-in screen that does nothing.
export const dynamic = "force-dynamic";

export default async function LockPage() {
  const s = await getSettings();
  const passed = gatePassed(s, (await cookies()).get(GATE_COOKIE)?.value);
  const hours = describeWorkHours(normalizeWorkHours(s.workHours));
  return (
    <main className="min-h-dvh grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] bg-white">
      {/* the brand side: solid blue, the logo's red as a rule */}
      <section className="bg-brand-600 text-white px-6 py-7 sm:px-10 lg:px-14 lg:py-12 flex flex-col border-b-4 lg:border-b-0 lg:border-r-4 border-signal-500">
        <Logo variant="white" className="h-9 sm:h-10 self-start" />
        <div className="hidden lg:block mt-auto">
          <h1 className="font-display text-6xl font-semibold leading-[0.95] tracking-tight">Shop workstation</h1>
          <p className="mt-5 text-lg text-brand-100 max-w-md">
            Check-ins, work orders and the bench clock for the shop in Odessa, Florida.
          </p>
          <dl className="mt-10 border-t border-white/25 text-[15px]">
            {hours.map((h) => {
              const cut = h.indexOf(" ");
              return (
                <div key={h} className="flex justify-between py-2.5 border-b border-white/25">
                  <dt className="text-brand-100">{h.slice(0, cut)}</dt>
                  <dd className="font-medium">{h.slice(cut + 1)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-4xl font-semibold tracking-tight text-ink-900">{passed ? "Sign in" : "Shop password"}</h2>
          <p className="text-ink-500 mt-1.5 mb-7">
            {passed ? "Choose your profile to sign in" : "Enter the shop password to continue"}
          </p>
          {passed ? (
            <Suspense>
              <SignIn />
            </Suspense>
          ) : (
            <Gate />
          )}
          <p className="text-xs text-ink-400 mt-8">Staff access only</p>
        </div>
      </section>
    </main>
  );
}
