"use client";

import { useEffect, useState } from "react";
import { BadgeDollarSign } from "lucide-react";

type Feed = {
  visible: boolean;
  amount?: number;
  online?: number;
  voided?: number;
  amountPerBuild?: number;
  noPhotos?: number;
  photosMin?: number;
  waiting?: Array<{ entryId: number; job: string; photos: number }>;
};

/** A technician's own bonus for the week. Renders nothing until the owner switches the bonus on for technicians. */
export function MyBonus() {
  const [feed, setFeed] = useState<Feed | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/tech/bonus", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((f) => alive && setFeed(f))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!feed?.visible) return null;
  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-5 py-4 flex items-center gap-4">
      <BadgeDollarSign className="w-7 h-7 text-emerald-600 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-emerald-900">My build bonus this week</p>
        <p className="text-[13px] text-emerald-800">
          {feed.online || 0} online order{feed.online === 1 ? "" : "s"} built · ${feed.amountPerBuild} each
          {feed.voided ? ` · ${feed.voided} taken out for a return` : ""}
        </p>
        {feed.waiting && feed.waiting.length > 0 && (
          <p className="mt-1 text-[13px] font-semibold text-amber-800">
            Waiting for build photos ({feed.photosMin} each):{" "}
            {feed.waiting.map((w, i) => (
              <span key={w.entryId}>
                {i > 0 && ", "}
                <a href={`/entry/${w.entryId}`} className="underline">
                  #{w.job}
                </a>
              </span>
            ))}
          </p>
        )}
      </div>
      <p className="text-2xl font-extrabold text-emerald-700">${feed.amount || 0}</p>
    </div>
  );
}
