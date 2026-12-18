import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/session";
import { attachmentFile } from "@/lib/assistant";

/** Download a spreadsheet the assistant made. Only the person it was made for can fetch it. */
export async function GET(req: NextRequest) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = parseInt(req.nextUrl.searchParams.get("m") || "", 10);
  const index = parseInt(req.nextUrl.searchParams.get("i") || "0", 10);
  if (!id || isNaN(index) || index < 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const file = await attachmentFile(session.uid, id, index);
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${file.name.replace(/[^a-z0-9.-]/gi, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
