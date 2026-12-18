import { NextRequest, NextResponse, after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";
import { getSettings } from "@/lib/settings";
import { askAssistant, assistantConfig } from "@/lib/assistant";
import { normalizePhone, toE164 } from "@/lib/utils";
import { shopTime, DEFAULT_TIMEZONE } from "@/lib/work-hours";

/**
 * Questions to the shop assistant from WhatsApp. Twilio posts each message the
 * shop's WhatsApp number receives here (set this URL as the number's "when a
 * message comes in" webhook). Only staff are answered: the sender's number must
 * be the phone on an active workstation account. Everyone else gets no reply.
 *
 * Twilio wants an answer within 15 seconds and the assistant can take longer,
 * so the request is acknowledged empty and the answer is sent as a new message.
 * That is a reply inside the 24 hours after the person wrote, so it needs no template.
 */
const EMPTY = new NextResponse("<Response></Response>", { headers: { "Content-Type": "text/xml" } });

const digits = (v: string) => normalizePhone(v).replace(/\D/g, "").slice(-10);

export async function POST(req: NextRequest) {
  const s = await getSettings();
  const raw = await req.text();
  const params = Object.fromEntries(new URLSearchParams(raw));
  if (!s.twilioAuthToken || !s.twilioAccountSid) return NextResponse.json({ error: "Not configured" }, { status: 503 });

  const { default: twilio } = await import("twilio");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const url = `https://${host}${req.nextUrl.pathname}${req.nextUrl.search}`;
  if (!twilio.validateRequest(s.twilioAuthToken, req.headers.get("x-twilio-signature") || "", url, params)) {
    return NextResponse.json({ error: "Bad signature" }, { status: 403 });
  }

  const from = String(params.From || "");
  const text = String(params.Body || "").trim().slice(0, 4000);
  if (!from.startsWith("whatsapp:") || !text) return EMPTY;
  const ai = assistantConfig(s);
  if (!s.whatsappEnabled || !s.whatsappFrom || !ai.enabled || !ai.apiKey) return EMPTY;

  const want = digits(from.slice(9));
  if (want.length !== 10) return EMPTY;
  const db = await getDb();
  const staff = await db.select({ id: users.id, name: users.name, role: users.role, phone: users.phone }).from(users).where(eq(users.active, true));
  const who = staff.find((u) => u.phone && digits(u.phone) === want);
  if (!who) return EMPTY;

  const tz = typeof s.timezone === "string" && s.timezone ? s.timezone : DEFAULT_TIMEZONE;
  const threadId = `wa-${shopTime(new Date(), tz).dateKey}`;
  const fromNumber = toE164(s.whatsappFrom);
  const send = async (body: string) => {
    const client = twilio(s.twilioAccountSid, s.twilioAuthToken);
    // WhatsApp carries 1,600 characters a message.
    for (let i = 0; i < body.length && i < 4800; i += 1500) {
      await client.messages.create({ from: `whatsapp:${fromNumber}`, to: from, body: body.slice(i, i + 1500) });
    }
  };

  after(async () => {
    try {
      const turn = await askAssistant({ userId: who.id, userName: who.name, admin: who.role === "admin", threadId, message: text });
      const extras = (turn.attachments || []).length;
      const plain = turn.text.replace(/\*\*(.+?)\*\*/g, "*$1*").replace(/^#{1,4}\s+/gm, "");
      await send(extras ? `${plain}\n\n(${extras === 1 ? "There is a drawing or file" : "There are drawings or files"} with this answer: open the Assistant on the workstation to see ${extras === 1 ? "it" : "them"}.)` : plain);
    } catch (err) {
      console.error("whatsapp assistant", err);
      await send("I could not answer that just now. Try again in a minute, or ask on the workstation.").catch(() => {});
    }
  });
  return EMPTY;
}
