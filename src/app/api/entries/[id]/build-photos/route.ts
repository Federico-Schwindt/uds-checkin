import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, entries, buildPhotos } from "@/db";
import { sessionFromRequest } from "@/lib/session";
import { storeDataUrl } from "@/lib/storage";
import { logActivity } from "@/lib/audit";
import { actorLabel } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { bonusConfig } from "@/lib/bonus";

const MAX_PHOTOS = 12;

async function list(entryId: number) {
  const db = await getDb();
  return db.select().from(buildPhotos).where(eq(buildPhotos.entryId, entryId)).orderBy(asc(buildPhotos.id));
}

/** The photos of the finished build on a job, and how many the bonus asks for. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const cfg = bonusConfig(await getSettings());
  return NextResponse.json({ photos: await list(id), needed: cfg.photosMin }, { headers: { "Cache-Control": "no-store" } });
}

/** Add one photo of the finished build. Any signed-in person on the job can. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const body = await req.json().catch(() => null);
  const photo = typeof body?.photo === "string" ? body.photo : "";
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > 9_000_000) {
    return NextResponse.json({ error: "Send one photo, as JPEG, PNG or WebP." }, { status: 400 });
  }
  const db = await getDb();
  const [entry] = await db.select({ id: entries.id }).from(entries).where(and(eq(entries.id, id), isNull(entries.deletedAt)));
  if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const have = await list(id);
  if (have.length >= MAX_PHOTOS) return NextResponse.json({ error: `A job holds up to ${MAX_PHOTOS} build photos.` }, { status: 400 });
  const url = await storeDataUrl(photo, `build-${id}`);
  if (!url) return NextResponse.json({ error: "The photo could not be read." }, { status: 400 });
  await db.insert(buildPhotos).values({ entryId: id, url, uploadedByUserId: session.uid, uploadedBy: session.name || "" });
  await logActivity({
    actor: actorLabel(session),
    req,
    action: "entry.build_photo",
    entity: "entry",
    entityId: id,
    summary: `Entry #${id}: build photo added (${have.length + 1})`,
  });
  return NextResponse.json({ photos: await list(id) });
}

/** Take a photo off the job: whoever added it, or an admin. The file itself is kept. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await ctx.params).id);
  const photoId = Number(req.nextUrl.searchParams.get("photo"));
  if (!Number.isInteger(id) || !Number.isInteger(photoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const db = await getDb();
  const [row] = await db.select().from(buildPhotos).where(and(eq(buildPhotos.id, photoId), eq(buildPhotos.entryId, id)));
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (session.role !== "admin" && row.uploadedByUserId !== session.uid) {
    return NextResponse.json({ error: "Only the person who added it, or an admin, can take it off." }, { status: 403 });
  }
  await db.delete(buildPhotos).where(eq(buildPhotos.id, photoId));
  await logActivity({
    actor: actorLabel(session),
    req,
    action: "entry.build_photo_removed",
    entity: "entry",
    entityId: id,
    summary: `Entry #${id}: build photo taken off`,
  });
  return NextResponse.json({ photos: await list(id) });
}
