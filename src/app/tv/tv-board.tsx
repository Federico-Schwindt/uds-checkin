"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TvBoard as Board } from "@/lib/tv-board";

const LEVEL = {
  ok: { color: "#34d399", glow: "rgba(52,211,153,.35)", label: "On time" },
  warn: { color: "#fbbf24", glow: "rgba(251,191,36,.35)", label: "Near the limit" },
  over: { color: "#fb7185", glow: "rgba(251,113,133,.45)", label: "Over the limit" },
} as const;

const AVATARS = ["#2f6bff", "#8b5cf6", "#06b6d4", "#f59e0b", "#ec4899", "#10b981"];

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "?";
}

function face(totalSeconds: number): { h: string; m: string; s: string } {
  const t = Math.max(0, Math.floor(totalSeconds));
  return {
    h: String(Math.floor(t / 3600)),
    m: String(Math.floor((t % 3600) / 60)).padStart(2, "0"),
    s: String(t % 60).padStart(2, "0"),
  };
}

function ago(iso: string, now: number): string {
  if (!iso) return "";
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

/**
 * The shop TV: every job on the bench with a clock that ticks, what is waiting,
 * what is next and what got done today. Built for a 16:9 wall screen read from
 * across the shop, so every size hangs off the viewport width.
 */
export function TvBoard({ boardKey }: { boardKey: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const [offline, setOffline] = useState(false);
  const [flash, setFlash] = useState<{ job: string; by: string; vehicle: string } | null>(null);
  const [chrome, setChrome] = useState(true);
  const [full, setFull] = useState(false);
  const knownDone = useRef<Set<number> | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/tv?key=${encodeURIComponent(boardKey)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const b = (await res.json()) as Board;
      // A job finished since the last look gets its moment on the screen.
      const ids = new Set(b.doneToday.map((d) => d.id));
      if (knownDone.current) {
        const fresh = b.doneToday.find((d) => !knownDone.current!.has(d.id));
        if (fresh) {
          setFlash({ job: fresh.job, by: fresh.by, vehicle: fresh.vehicle });
          setTimeout(() => setFlash(null), 9000);
        }
      }
      knownDone.current = ids;
      setBoard(b);
      setFetchedAt(Date.now());
      setNowMs(Date.now());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [boardKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates happen after the fetch resolves
    load();
    const poll = setInterval(load, 5000);
    const second = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(second);
    };
  }, [load]);

  // Keep the screen awake, and bring the lock back when the tab returns.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = async () => {
      try {
        lock = (await nav.wakeLock?.request("screen")) || null;
      } catch {
        // Not supported or not allowed — the TV's own settings have to keep it on.
      }
    };
    ask();
    const onVisible = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  // The button and the pointer fade out when nobody is touching the screen.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setChrome(true);
      clearTimeout(timer);
      timer = setTimeout(() => setChrome(false), 4000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else root.current?.requestFullscreen().catch(() => {});
  };

  const shopClock = useMemo(() => {
    const tz = board?.timezone || "America/New_York";
    const d = new Date(nowMs);
    try {
      return {
        time: d.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }),
        date: d.toLocaleDateString("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }),
      };
    } catch {
      return { time: "", date: "" };
    }
  }, [board?.timezone, nowMs]);

  if (!board) {
    return (
      <div className="tv" ref={root}>
        <style>{CSS}</style>
        <div className="tv-loading">
          <div className="tv-pulse" />
          <p>{offline ? "Cannot reach the workstation. Retrying…" : "Loading the shop board…"}</p>
        </div>
      </div>
    );
  }

  const elapsed = board.shopOpen ? Math.max(0, (nowMs - fetchedAt) / 1000) : 0;
  const over = board.clocks.filter((c) => c.level === "over").length;
  const cols = board.clocks.length <= 1 ? 1 : board.clocks.length <= 4 ? 2 : 3;
  const best = board.week[0]?.done || 1;

  return (
    <div className={`tv${chrome ? "" : " tv-idle"}`} ref={root}>
      <style>{CSS}</style>
      <div className="tv-bg" />

      <header className="tv-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/uds-logo-white.png" alt={board.businessName} className="tv-logo" />
        <span className="tv-title">Shop board</span>
        <span className={`tv-live${offline ? " off" : ""}`}>
          <i /> {offline ? "Reconnecting" : "Live"}
        </span>
        <span className="tv-spacer" />
        <span className={`tv-shop ${board.shopOpen ? "open" : "closed"}`}>{board.shopOpen ? "Shop open" : "Shop closed"}</span>
        <div className="tv-now">
          <b>{shopClock.time}</b>
          <span>{shopClock.date}</span>
        </div>
      </header>

      <section className="tv-kpis">
        <Kpi label="On the bench" value={board.clocks.length} tone="blue" />
        <Kpi label="Over the limit" value={over} tone={over ? "red" : "green"} />
        <Kpi label="Done today" value={board.doneToday.length} tone="green" />
        <Kpi label="On hold" value={board.onHold.length} tone={board.onHold.length ? "amber" : "muted"} />
        <Kpi label="In the queue" value={board.queueTotal} tone="muted" />
      </section>

      <main className="tv-main">
        <section className="tv-bench">
          <h2>
            On the bench now
            {!board.shopOpen && <em>Clocks paused until the shop opens</em>}
            {board.shopOpen && !board.clockOn && <em>Job clock is switched off</em>}
          </h2>
          {board.clocks.length === 0 ? (
            <div className="tv-empty">
              <b>Nothing on the bench</b>
              <span>Set a job to Ongoing and it shows up here with its clock.</span>
            </div>
          ) : (
            <div className="tv-cards" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {board.clocks.slice(0, 9).map((c) => {
                const lv = LEVEL[c.level];
                const secs = c.shiftSeconds + elapsed;
                const f = face(secs);
                const pct = Math.min(1, secs / 60 / Math.max(1, c.thresholdMinutes));
                const r = 54;
                const circ = 2 * Math.PI * r;
                return (
                  <article
                    key={c.entryId}
                    className={`tv-card ${c.level}${cols === 1 ? " solo" : ""}`}
                    style={{ ["--lv" as string]: lv.color, ["--glow" as string]: lv.glow }}
                  >
                    <div className="tv-card-top">
                      <span className="tv-avatar" style={{ background: AVATARS[(c.userId || 0) % AVATARS.length] }}>
                        {initials(c.userName)}
                      </span>
                      <div className="tv-who">
                        <b>{c.userName || "Unassigned"}</b>
                        <span>
                          {c.online ? "Online order" : "Shop job"} · #{c.jobNumber}
                        </span>
                      </div>
                      <span className="tv-chip">{c.pending ? "Waiting for an answer" : lv.label}</span>
                    </div>
                    <div className="tv-card-mid">
                      <svg viewBox="0 0 120 120" className="tv-ring" aria-hidden>
                        <circle cx="60" cy="60" r={r} className="track" />
                        <circle
                          cx="60"
                          cy="60"
                          r={r}
                          className="arc"
                          strokeDasharray={circ}
                          strokeDashoffset={circ * (1 - pct)}
                          transform="rotate(-90 60 60)"
                        />
                        <text x="60" y="58" textAnchor="middle" className="pct">
                          {Math.round(pct * 100)}%
                        </text>
                        <text x="60" y="74" textAnchor="middle" className="cap">
                          of limit
                        </text>
                      </svg>
                      <div className="tv-time">
                        <p className="tv-digits">
                          {f.h}
                          <i>:</i>
                          {f.m}
                          <small>
                            <i>:</i>
                            {f.s}
                          </small>
                        </p>
                        <p className="tv-veh">{c.vehicle || "No vehicle"}</p>
                        <p className="tv-cust">{c.customer}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {board.free.length > 0 && (
            <p className="tv-free">
              <b>Free now:</b> {board.free.join(" · ")}
            </p>
          )}
        </section>

        <aside className="tv-side">
          <Panel title="Up next" count={board.queueTotal}>
            {board.queue.map((j) => (
              <Row key={j.id} tag={j.online ? "Online" : "Shop"} title={`#${j.job} · ${j.vehicle || j.customer}`} sub={`${j.customer} · ${ago(j.at, nowMs)}`} />
            ))}
            {board.queue.length === 0 && <p className="tv-none">The queue is empty.</p>}
          </Panel>
          <Panel title="On hold" count={board.onHold.length} tone="amber">
            {board.onHold.slice(0, 4).map((j) => (
              <Row key={j.id} tag="Hold" tone="amber" title={`#${j.job} · ${j.vehicle || j.customer}`} sub={j.note || "No reason given"} />
            ))}
            {board.onHold.length === 0 && <p className="tv-none">Nothing is waiting.</p>}
          </Panel>
          <Panel title="Done today" count={board.doneToday.length} tone="green">
            {board.doneToday.slice(0, 4).map((j) => (
              <Row key={j.id} tag="Done" tone="green" title={`#${j.job} · ${j.vehicle || j.customer}`} sub={`${j.by || "Team"} · ${ago(j.at, nowMs)}`} />
            ))}
            {board.doneToday.length === 0 && <p className="tv-none">First one of the day is still on the bench.</p>}
          </Panel>
          {board.week.length > 0 && (
            <Panel title="Built this week">
              {board.week.map((w) => (
                <div key={w.name} className="tv-bar">
                  <span>{w.name}</span>
                  <i>
                    <u style={{ width: `${Math.max(6, (w.done / best) * 100)}%` }} />
                  </i>
                  <b>{w.done}</b>
                </div>
              ))}
            </Panel>
          )}
        </aside>
      </main>

      {board.notices.length > 0 && (
        <footer className="tv-foot">
          <span>Notices</span>
          <div className="tv-marquee">
            <p style={{ animationDuration: `${Math.max(18, board.notices.map((n) => n.title + n.body).join("").length / 6)}s` }}>
              {board.notices.map((n, i) => (
                <span key={i}>
                  <b>{n.title}</b> {n.body}
                </span>
              ))}
            </p>
          </div>
        </footer>
      )}

      {flash && (
        <div className="tv-flash">
          <div>
            <span>✓</span>
            <b>Order #{flash.job} completed</b>
            <p>
              {flash.vehicle}
              {flash.by ? ` · built by ${flash.by}` : ""}
            </p>
          </div>
        </div>
      )}

      <button type="button" className="tv-full" onClick={toggleFull}>
        {full ? "Exit full screen" : "Full screen"}
      </button>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`tv-kpi ${tone}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Panel({ title, count, tone, children }: { title: string; count?: number; tone?: string; children: React.ReactNode }) {
  return (
    <section className={`tv-panel ${tone || ""}`}>
      <h3>
        {title}
        {count != null && <em>{count}</em>}
      </h3>
      {children}
    </section>
  );
}

function Row({ tag, tone, title, sub }: { tag: string; tone?: string; title: string; sub: string }) {
  return (
    <div className="tv-row">
      <span className={`tv-tag ${tone || ""}`}>{tag}</span>
      <div>
        <b>{title}</b>
        <span>{sub}</span>
      </div>
    </div>
  );
}

const CSS = `
.tv{position:fixed;inset:0;overflow:hidden;background:#060a13;color:#eef2ff;font-size:clamp(9px,.86vw,24px);display:flex;flex-direction:column;padding:1.6em 2em 1.4em;gap:1.2em;font-family:var(--font-poppins),system-ui,sans-serif}
.tv.tv-idle{cursor:none}
.tv-bg{position:absolute;inset:0;pointer-events:none;background:radial-gradient(60em 34em at 12% -10%,rgba(47,107,255,.28),transparent 60%),radial-gradient(50em 30em at 100% 110%,rgba(139,92,246,.16),transparent 60%),linear-gradient(180deg,#0a1020,#060a13)}
.tv-bg:after{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:4em 4em;mask-image:linear-gradient(180deg,rgba(0,0,0,.7),transparent 75%)}
.tv>*:not(.tv-bg){position:relative}
.tv-head{display:flex;align-items:center;gap:1.4em}
.tv-logo{height:2.6em;width:auto}
.tv-title{font-size:1.15em;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#93a4c8;border-left:1px solid rgba(255,255,255,.16);padding-left:1.2em}
.tv-live{display:inline-flex;align-items:center;gap:.55em;font-size:.95em;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#34d399;background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);padding:.35em .9em;border-radius:99em}
.tv-live i{width:.6em;height:.6em;border-radius:50%;background:#34d399;box-shadow:0 0 0 0 rgba(52,211,153,.7);animation:tv-ping 1.6s infinite}
.tv-live.off{color:#fbbf24;background:rgba(251,191,36,.12);border-color:rgba(251,191,36,.35)}
.tv-live.off i{background:#fbbf24;animation:none}
.tv-spacer{flex:1}
.tv-shop{font-size:1em;font-weight:700;padding:.4em 1em;border-radius:99em}
.tv-shop.open{color:#a7f3d0;background:rgba(52,211,153,.12)}
.tv-shop.closed{color:#cbd5e1;background:rgba(255,255,255,.08)}
.tv-now{text-align:right;line-height:1.1}
.tv-now b{display:block;font-size:2.7em;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.tv-now span{font-size:1em;color:#93a4c8}
.tv-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1em}
.tv-kpi{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);border-radius:1.1em;padding:.9em 1.3em;display:flex;align-items:baseline;gap:.8em;backdrop-filter:blur(6px)}
.tv-kpi b{font-size:3em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.tv-kpi span{font-size:1.05em;font-weight:600;color:#93a4c8;text-transform:uppercase;letter-spacing:.1em}
.tv-kpi.blue b{color:#7aa2ff}.tv-kpi.green b{color:#34d399}.tv-kpi.red b{color:#fb7185}.tv-kpi.amber b{color:#fbbf24}.tv-kpi.muted b{color:#e2e8f0}
.tv-kpi.red{border-color:rgba(251,113,133,.45);background:rgba(251,113,133,.08)}
.tv-main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,2.15fr) minmax(0,1fr);gap:1.4em}
.tv-bench{min-height:0;display:flex;flex-direction:column;gap:1em}
.tv-bench h2,.tv-panel h3{margin:0;font-size:1.05em;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#93a4c8;display:flex;align-items:center;gap:1em}
.tv-bench h2 em{font-style:normal;letter-spacing:.04em;text-transform:none;font-weight:600;color:#fbbf24;background:rgba(251,191,36,.12);padding:.2em .8em;border-radius:99em}
.tv-cards{flex:1;min-height:0;display:grid;gap:1.1em;grid-auto-rows:minmax(0,1fr)}
.tv-card{background:linear-gradient(160deg,rgba(255,255,255,.075),rgba(255,255,255,.025));border:1px solid rgba(255,255,255,.1);border-left:.4em solid var(--lv);border-radius:1.4em;padding:1.3em 1.5em;display:flex;flex-direction:column;gap:.9em;min-height:0;box-shadow:0 1.2em 3em -1.6em var(--glow);animation:tv-in .5s ease-out both}
.tv-card.over{animation:tv-in .5s ease-out both,tv-alert 2.4s ease-in-out infinite}
.tv-card-top{display:flex;align-items:center;gap:1em}
.tv-avatar{width:3.2em;height:3.2em;border-radius:1em;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.15em;color:#fff;flex:none}
.tv-who{min-width:0;flex:1;line-height:1.2}
.tv-who b{display:block;font-size:1.6em;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-who span{font-size:1em;color:#93a4c8;font-weight:600}
.tv-chip{font-size:.95em;font-weight:700;color:var(--lv);background:color-mix(in srgb,var(--lv) 14%,transparent);border:1px solid color-mix(in srgb,var(--lv) 40%,transparent);padding:.35em .9em;border-radius:99em;white-space:nowrap}
.tv-card-mid{flex:1;min-height:0;display:flex;align-items:center;gap:1.5em}
.tv-ring{height:100%;max-height:9.5em;min-height:5em;aspect-ratio:1;flex:none}
.tv-ring .track{fill:none;stroke:rgba(255,255,255,.09);stroke-width:9}
.tv-ring .arc{fill:none;stroke:var(--lv);stroke-width:9;stroke-linecap:round;transition:stroke-dashoffset 1s linear;filter:drop-shadow(0 0 .35em var(--glow))}
.tv-ring .pct{fill:#fff;font-size:22px;font-weight:800}
.tv-ring .cap{fill:#93a4c8;font-size:9px;font-weight:600;letter-spacing:.08em;text-transform:uppercase}
.tv-time{min-width:0;flex:1}
.tv-digits{margin:0;font-size:5.4em;font-weight:800;line-height:.95;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--lv);text-shadow:0 0 .5em var(--glow)}
.tv-digits i{font-style:normal;opacity:.55;margin:0 .04em;animation:tv-blink 1s steps(1) infinite}
.tv-digits small{font-size:.42em;font-weight:700;opacity:.8}
.tv-card.solo .tv-digits{font-size:9em}
.tv-veh{margin:.5em 0 0;font-size:1.45em;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-cust{margin:.1em 0 0;font-size:1.05em;color:#93a4c8}
.tv-empty{flex:1;border:2px dashed rgba(255,255,255,.14);border-radius:1.4em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.5em;text-align:center}
.tv-empty b{font-size:2.2em}.tv-empty span{font-size:1.2em;color:#93a4c8}
.tv-free{margin:0;font-size:1.1em;color:#cbd5e1}.tv-free b{color:#34d399}
.tv-side{min-height:0;display:flex;flex-direction:column;gap:1em;overflow:hidden}
.tv-panel{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:1.2em;padding:1em 1.2em;display:flex;flex-direction:column;gap:.7em;min-height:0}
.tv-panel h3 em{font-style:normal;letter-spacing:0;margin-left:auto;font-size:1.1em;color:#e2e8f0;background:rgba(255,255,255,.1);padding:.05em .7em;border-radius:99em}
.tv-row{display:flex;align-items:flex-start;gap:.8em;animation:tv-in .4s ease-out both}
.tv-row div{min-width:0;flex:1;line-height:1.25}
.tv-row b{display:block;font-size:1.15em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-row div span{display:block;font-size:.95em;color:#93a4c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-tag{font-size:.8em;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:.3em .6em;border-radius:.5em;background:rgba(122,162,255,.16);color:#a9c1ff;flex:none;margin-top:.15em}
.tv-tag.amber{background:rgba(251,191,36,.16);color:#fcd34d}.tv-tag.green{background:rgba(52,211,153,.16);color:#6ee7b7}
.tv-none{margin:0;font-size:1em;color:#64748b}
.tv-bar{display:grid;grid-template-columns:8em 1fr 2em;align-items:center;gap:.8em;font-size:1.1em}
.tv-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
.tv-bar i{height:.7em;border-radius:99em;background:rgba(255,255,255,.08);overflow:hidden}
.tv-bar u{display:block;height:100%;border-radius:99em;background:linear-gradient(90deg,#2f6bff,#8b5cf6);transition:width .8s ease}
.tv-bar b{text-align:right;font-variant-numeric:tabular-nums}
.tv-foot{display:flex;align-items:center;gap:1.2em;background:rgba(47,107,255,.14);border:1px solid rgba(47,107,255,.35);border-radius:99em;padding:.55em 1.2em;overflow:hidden}
.tv-foot>span{font-size:.9em;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#a9c1ff;flex:none}
.tv-marquee{overflow:hidden;flex:1;mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}
.tv-marquee p{margin:0;display:inline-flex;gap:4em;white-space:nowrap;padding-left:100%;animation:tv-scroll linear infinite;font-size:1.15em}
.tv-marquee b{color:#fff;margin-right:.5em}
.tv-flash{position:absolute!important;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,10,19,.72);backdrop-filter:blur(8px);animation:tv-fade 9s ease both;z-index:5}
.tv-flash div{text-align:center;padding:3em 5em;border-radius:2em;background:linear-gradient(160deg,rgba(52,211,153,.25),rgba(52,211,153,.06));border:2px solid rgba(52,211,153,.6);box-shadow:0 0 8em rgba(52,211,153,.35);animation:tv-pop .6s cubic-bezier(.2,1.4,.4,1) both}
.tv-flash span{display:inline-flex;width:2em;height:2em;border-radius:50%;background:#34d399;color:#04130c;align-items:center;justify-content:center;font-size:3em;font-weight:800}
.tv-flash b{display:block;font-size:4em;font-weight:800;margin-top:.3em}
.tv-flash p{margin:.3em 0 0;font-size:1.8em;color:#a7f3d0}
.tv-full{position:absolute!important;left:50%;top:1.5em;transform:translateX(-50%);font:inherit;font-size:1em;font-weight:700;color:#fff;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:99em;padding:.6em 1.3em;cursor:pointer;transition:opacity .4s;z-index:6}
.tv-idle .tv-full{opacity:0;pointer-events:none}
.tv-loading{margin:auto;text-align:center;font-size:1.6em;color:#93a4c8;display:flex;flex-direction:column;align-items:center;gap:1.2em}
.tv-pulse{width:3em;height:3em;border-radius:50%;background:#2f6bff;animation:tv-ping 1.4s infinite}
@keyframes tv-ping{0%{box-shadow:0 0 0 0 rgba(52,211,153,.6)}70%{box-shadow:0 0 0 .9em rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}
@keyframes tv-blink{50%{opacity:.15}}
@keyframes tv-in{from{opacity:0;transform:translateY(.8em)}to{opacity:1;transform:none}}
@keyframes tv-alert{0%,100%{box-shadow:0 1.2em 3em -1.6em var(--glow)}50%{box-shadow:0 0 0 .18em rgba(251,113,133,.5),0 1.2em 4em -1em var(--glow)}}
@keyframes tv-scroll{to{transform:translateX(-100%)}}
@keyframes tv-fade{0%{opacity:0}6%,88%{opacity:1}100%{opacity:0}}
@keyframes tv-pop{from{transform:scale(.7);opacity:0}to{transform:none;opacity:1}}
@media (max-aspect-ratio:1/1){.tv-main{grid-template-columns:1fr}.tv-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.tv{font-size:clamp(9px,1.8vw,20px);overflow:auto;position:static;min-height:100dvh}}
@media (prefers-reduced-motion:reduce){.tv *{animation:none!important}}
`;
