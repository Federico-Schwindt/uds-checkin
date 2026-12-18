import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { bonusConfig, getBonusWeek } from "@/lib/bonus";

/** A technician's own bonus for the week — and nothing at all until the owner switches it on. */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const cfg = bonusConfig(await getSettings());
  if (!cfg.visibleToTechs) return NextResponse.json({ visible: false }, { headers: { "Cache-Control": "no-store" } });
  const week = await getBonusWeek(undefined, { userId: session.uid });
  const mine = week.rows[0];
  return NextResponse.json(
    {
      visible: true,
      from: week.from,
      to: week.to,
      amountPerBuild: week.amountPerBuild,
      online: mine?.online || 0,
      voided: mine?.voided || 0,
      noPhotos: mine?.noPhotos || 0,
      photosMin: cfg.photosMin,
      waiting: (mine?.builds || []).filter((x) => x.photosMissing).map((x) => ({ entryId: x.entryId, job: x.jobNumber, photos: x.photos })),
      amount: mine?.amount || 0,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
