import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getTvKey, isTvKey } from "@/lib/tv-board";
import { TvBoard } from "./tv-board";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shop board | UDS", robots: { index: false, follow: false } };

/**
 * The shop TV. A wall screen cannot type a password, so the address carries a
 * key; an admin who is signed in is sent to the keyed address to bookmark it.
 */
export default async function TvPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  if (!(await isTvKey(key))) {
    const session = await getSession();
    if (session?.role === "admin") redirect(`/tv?key=${encodeURIComponent(await getTvKey())}`);
    redirect("/lock");
  }
  return <TvBoard boardKey={key!} />;
}
