import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { getTvBoard, isTvKey } from "@/lib/tv-board";

/** The TV board's feed. Opens with the board key, or for an admin who is signed in. */
export async function GET(req: NextRequest) {
  const ok =
    sessionFromRequest(req)?.role === "admin" || (await isTvKey(req.nextUrl.searchParams.get("key")));
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getTvBoard(), { headers: { "Cache-Control": "no-store" } });
}
