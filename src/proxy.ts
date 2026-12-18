import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, verifySessionToken } from "@/lib/auth";

/**
 * Reachable without a session. The inbound-mail routes are public because they
 * are called by a mail provider or a scheduler; each checks its own shared secret.
 * The integration routes are called by the online store and check a signature
 * made with INTEGRATION_SECRET on every request (src/lib/integration.ts).
 * The TV board has no keyboard to sign in with: it opens with a key in its address, checked by the page and its feed.
 */
const PUBLIC_PREFIXES = ["/lock", "/api/auth/", "/api/inbound/", "/api/integrations/", "/manifest.webmanifest", "/tv", "/api/tv"];

/** Admin-only areas — technicians are bounced to the station. */
const ADMIN_PREFIXES = ["/admin", "/api/admin"];

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`) || (p.endsWith("/") && pathname.startsWith(p)))) {
    const res = NextResponse.next();
    // Browsers and proxies must not hold on to the sign-in screen; an old copy
    // would keep showing a form that no longer matches the app.
    if (pathname === "/lock") res.headers.set("Cache-Control", "no-store, must-revalidate");
    return res;
  }

  const session = verifySessionToken(req.cookies.get(AUTH_COOKIE)?.value);
  const isApi = pathname.startsWith("/api/");

  if (!session) {
    if (isApi) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL("/lock", req.nextUrl);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const wantsAdmin = ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (wantsAdmin && session.role !== "admin") {
    if (isApi) return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    return NextResponse.redirect(new URL("/?denied=admin", req.nextUrl));
  }

  // The technician panel is personal; admins get the full team view instead.
  if ((pathname === "/tech" || pathname.startsWith("/tech/")) && session.role !== "tech") {
    return NextResponse.redirect(new URL("/admin/team", req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
