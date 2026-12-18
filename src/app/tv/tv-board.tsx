"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TvBoard as Board } from "@/lib/tv-board";

const LEVEL = {
  ok: { color: "#3b82f6", label: "On time" },
  warn: { color: "#f2a900", label: "Near the limit" },
  over: { color: "#e11b22", label: "Over the limit" },
} as const;

function span(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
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
        <p className="tv-loading">{offline ? "Cannot reach the workstation. Retrying…" : "Loading the shop board…"}</p>
      </div>
    );
  }

  const elapsed = board.shopOpen ? Math.max(0, (nowMs - fetchedAt) / 1000) : 0;
  const over = board.clocks.filter((c) => c.level === "over").length;
  const rows = board.clocks.slice(0, 8);
  const density = rows.length <= 3 ? "roomy" : rows.length <= 5 ? "regular" : "tight";
  const best = board.week[0]?.done || 1;
  const notice = board.notices.length ? board.notices[Math.floor(nowMs / 12_000) % board.notices.length] : null;
  const updated = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString("en-US", { timeZone: board.timezone, hour: "numeric", minute: "2-digit", second: "2-digit" })
    : "";

  return (
    <div className={`tv${chrome ? "" : " tv-idle"}`} ref={root}>
      <style>{CSS}</style>

      <header className="tv-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/uds-logo-white.png" alt={board.businessName} className="tv-logo" />
        <span className="tv-title">Shop board</span>
        <span className="tv-spacer" />
        <span className={`tv-live${offline ? " off" : ""}`}>
          <i />
          {offline ? "Reconnecting" : `Live, updated ${updated}`}
        </span>
        <div className="tv-now">
          <b>{shopClock.time}</b>
          <span>
            {shopClock.date}, {board.shopOpen ? "shop open" : "shop closed"}
          </span>
        </div>
      </header>

      <section className="tv-kpis">
        <Kpi label="On the bench" value={board.clocks.length} />
        <Kpi label="Over the limit" value={over} tone={over ? "red" : ""} />
        <Kpi label="Completed today" value={board.doneToday.length} />
        <Kpi label="On hold" value={board.onHold.length} tone={board.onHold.length ? "amber" : ""} />
        <Kpi label="Waiting to start" value={board.queueTotal} />
      </section>

      <main className="tv-main">
        <section className="tv-bench">
          <div className="tv-h">
            <h2>On the bench</h2>
            {!board.shopOpen && <span>Clocks are paused until the shop opens</span>}
            {board.shopOpen && !board.clockOn && <span>The job clock is switched off</span>}
            {board.shopOpen && board.clockOn && <span>Limit per job: {span(board.thresholdMinutes)} of shop time</span>}
          </div>
          {rows.length === 0 ? (
            <div className="tv-empty">
              <b>Nothing on the bench</b>
              <span>Set a job to Ongoing and it appears here with its clock.</span>
            </div>
          ) : (
            <div className={`tv-table ${density}`}>
              <div className="tv-tr tv-th">
                <span>Technician</span>
                <span>Job</span>
                <span>Time on job</span>
                <span>Against the limit</span>
              </div>
              {rows.map((c) => {
                const lv = LEVEL[c.level];
                const secs = c.shiftSeconds + elapsed;
                const f = face(secs);
                const mins = secs / 60;
                // The bar runs to one and a half times the limit, so an overrun is visible past the mark.
                const pct = Math.min(100, (mins / (c.thresholdMinutes * 1.5)) * 100);
                const status = c.pending
                  ? "Waiting for an answer"
                  : c.level === "over"
                    ? `Over by ${span(mins - c.thresholdMinutes)}`
                    : c.level === "warn"
                      ? `${span(c.thresholdMinutes - mins)} left`
                      : "On time";
                return (
                  <div key={c.entryId} className={`tv-tr ${c.level}`} style={{ ["--lv" as string]: lv.color }}>
                    <span className="tv-tech">{c.userName || "Unassigned"}</span>
                    <span className="tv-job">
                      <b>{c.vehicle || "No vehicle on file"}</b>
                      <em>
                        #{c.jobNumber}, {c.online ? "online order" : "shop job"}, {c.customer}
                      </em>
                    </span>
                    <span className="tv-clock">
                      {f.h}:{f.m}
                      <small>:{f.s}</small>
                    </span>
                    <span className="tv-limit">
                      <i>
                        <u style={{ width: `${pct}%` }} />
                        <s />
                      </i>
                      <em>{status}</em>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {board.free.length > 0 && <p className="tv-free">Free now: {board.free.join(", ")}</p>}
        </section>

        <aside className="tv-side">
          <List title="Up next" count={board.queueTotal} empty="The queue is empty.">
            {board.queue.slice(0, 5).map((j) => (
              <Row key={j.id} title={j.vehicle || j.customer} sub={`#${j.job}, ${j.online ? "online order" : "shop job"}`} right={ago(j.at, nowMs)} />
            ))}
          </List>
          <List title="On hold" count={board.onHold.length} empty="Nothing is on hold.">
            {board.onHold.slice(0, 4).map((j) => (
              <Row key={j.id} title={j.vehicle || j.customer} sub={`#${j.job}, ${j.note || "no reason given"}`} right="" />
            ))}
          </List>
          <List title="Completed today" count={board.doneToday.length} empty="None yet today.">
            {board.doneToday.slice(0, 4).map((j) => (
              <Row key={j.id} title={j.vehicle || j.customer} sub={`#${j.job}, ${j.by || "team"}`} right={ago(j.at, nowMs)} />
            ))}
          </List>
          {board.week.length > 0 && (
            <List title="Built this week" empty="">
              {board.week.map((w) => (
                <div key={w.name} className="tv-bar">
                  <span>{w.name}</span>
                  <i>
                    <u style={{ width: `${Math.max(4, (w.done / best) * 100)}%` }} />
                  </i>
                  <b>{w.done}</b>
                </div>
              ))}
            </List>
          )}
        </aside>
      </main>

      {notice && (
        <footer className="tv-foot">
          <b>{notice.title}</b>
          <span>{notice.body}</span>
        </footer>
      )}

      {flash && (
        <div className="tv-flash">
          <b>Order #{flash.job} completed</b>
          <span>
            {flash.vehicle}
            {flash.by ? `, built by ${flash.by}` : ""}
          </span>
        </div>
      )}

      <button type="button" className="tv-full" onClick={toggleFull}>
        {full ? "Exit full screen" : "Full screen"}
      </button>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className={`tv-kpi ${tone || ""}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function List({ title, count, empty, children }: { title: string; count?: number; empty: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children;
  const none = Array.isArray(items) && items.length === 0;
  return (
    <section className="tv-list">
      <div className="tv-h">
        <h2>{title}</h2>
        {count != null && <b>{count}</b>}
      </div>
      {none ? <p className="tv-none">{empty}</p> : items}
    </section>
  );
}

function Row({ title, sub, right }: { title: string; sub: string; right: string }) {
  return (
    <div className="tv-row">
      <div>
        <b>{title}</b>
        <span>{sub}</span>
      </div>
      {right && <em>{right}</em>}
    </div>
  );
}

const CSS = `
.tv{position:fixed;inset:0;overflow:hidden;background:#0b1730;color:#fff;font-size:clamp(9px,.9vw,26px);display:flex;flex-direction:column;font-family:var(--font-barlow),system-ui,sans-serif;line-height:1.25}
.tv.tv-idle{cursor:none}
.tv-head{display:flex;align-items:center;gap:1.6em;background:#1246ab;padding:1.1em 2.2em;border-bottom:.3em solid #e11b22}
.tv-logo{height:2.8em;width:auto}
.tv-title{font-family:var(--font-barlow-condensed),sans-serif;font-size:2em;font-weight:600;letter-spacing:.01em}
.tv-spacer{flex:1}
.tv-live{display:inline-flex;align-items:center;gap:.6em;font-size:1.1em;color:#d6e2fb}
.tv-live i{width:.65em;height:.65em;border-radius:50%;background:#5fd08f}
.tv-live.off i{background:#f2a900}
.tv-now{text-align:right}
.tv-now b{display:block;font-family:var(--font-barlow-condensed),sans-serif;font-size:3.1em;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}
.tv-now span{font-size:1.05em;color:#d6e2fb}
.tv-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border-bottom:1px solid #24365c;background:#0f1e3d}
.tv-kpi{padding:1em 2.2em;display:flex;align-items:baseline;gap:.9em;border-left:1px solid #24365c}
.tv-kpi:first-child{border-left:0}
.tv-kpi b{font-family:var(--font-barlow-condensed),sans-serif;font-size:4.2em;font-weight:600;line-height:.9;font-variant-numeric:tabular-nums}
.tv-kpi span{font-size:1.25em;color:#a9b9d8}
.tv-kpi.red b{color:#ff5a5f}.tv-kpi.red span{color:#ffb3b6}
.tv-kpi.amber b{color:#f2a900}
.tv-main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,2.3fr) minmax(0,1fr)}
.tv-bench{min-height:0;display:flex;flex-direction:column;padding:1.5em 2.2em 1.2em;gap:.9em}
.tv-h{display:flex;align-items:baseline;gap:1.2em}
.tv-h h2{margin:0;font-family:var(--font-barlow-condensed),sans-serif;font-size:1.9em;font-weight:600}
.tv-h span{font-size:1.1em;color:#a9b9d8}
.tv-h>b{margin-left:auto;font-family:var(--font-barlow-condensed),sans-serif;font-size:1.9em;font-weight:600;color:#a9b9d8;font-variant-numeric:tabular-nums}
.tv-table{flex:1;min-height:0;display:flex;flex-direction:column}
.tv-tr{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.9fr) minmax(0,1fr) minmax(0,1.5fr);align-items:center;gap:1.6em;padding:0 1.4em;border-bottom:1px solid #24365c;border-left:.45em solid var(--lv,transparent);flex:1;max-height:9.5em;min-height:0}
.tv-th{flex:none;padding-top:.5em;padding-bottom:.5em;font-size:1.05em;color:#8597ba;border-left-color:transparent}
.tv-tr.over{background:rgba(225,27,34,.13)}
.tv-tech{font-family:var(--font-barlow-condensed),sans-serif;font-size:2.5em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-job{min-width:0}
.tv-job b{display:block;font-size:1.65em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-job em{display:block;font-style:normal;font-size:1.1em;color:#a9b9d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-clock{font-family:var(--font-barlow-condensed),sans-serif;font-size:5em;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.tv-clock small{font-size:.5em;font-weight:500;color:#a9b9d8}
.tv-tr.over .tv-clock{color:#ff5a5f}
.tv-limit{min-width:0}
.tv-limit i{position:relative;display:block;height:.8em;background:#1d2e55}
.tv-limit u{display:block;height:100%;background:var(--lv);transition:width 1s linear}
.tv-limit s{position:absolute;left:66.666%;top:-.45em;bottom:-.45em;width:.16em;background:#fff}
.tv-limit em{display:block;margin-top:.55em;font-style:normal;font-size:1.3em;font-weight:500;color:#d6e2fb}
.tv-tr.over .tv-limit em{color:#ffb3b6;font-weight:600}
.tv-tr.warn .tv-limit em{color:#f2a900}
.tv-table.regular .tv-clock{font-size:4.2em}.tv-table.regular .tv-tech{font-size:2.2em}
.tv-table.tight .tv-clock{font-size:3.2em}.tv-table.tight .tv-tech{font-size:1.9em}.tv-table.tight .tv-job b{font-size:1.4em}.tv-table.tight .tv-limit em{font-size:1.1em;margin-top:.35em}
.tv-empty{flex:1;border:1px solid #24365c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4em;text-align:center}
.tv-empty b{font-family:var(--font-barlow-condensed),sans-serif;font-size:2.6em;font-weight:600}.tv-empty span{font-size:1.25em;color:#a9b9d8}
.tv-free{margin:0;font-size:1.25em;color:#a9b9d8}
.tv-side{min-height:0;overflow:hidden;background:#0f1e3d;border-left:1px solid #24365c;padding:1.5em 1.8em;display:flex;flex-direction:column;gap:1.5em}
.tv-list{display:flex;flex-direction:column;min-height:0}
.tv-list .tv-h{padding-bottom:.45em;border-bottom:2px solid #1246ab}
.tv-row{display:flex;align-items:center;gap:1em;padding:.55em 0;border-bottom:1px solid #24365c}
.tv-row div{min-width:0;flex:1}
.tv-row b{display:block;font-size:1.3em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-row span{display:block;font-size:1.02em;color:#a9b9d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tv-row em{font-style:normal;font-size:1.02em;color:#8597ba;white-space:nowrap}
.tv-none{margin:.6em 0 0;font-size:1.1em;color:#8597ba}
.tv-bar{display:grid;grid-template-columns:8.5em 1fr 2em;align-items:center;gap:.9em;font-size:1.25em;padding:.5em 0}
.tv-bar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}
.tv-bar i{height:.55em;background:#1d2e55}
.tv-bar u{display:block;height:100%;background:#3b82f6;transition:width .8s ease}
.tv-bar b{text-align:right;font-family:var(--font-barlow-condensed),sans-serif;font-size:1.3em;font-weight:600;font-variant-numeric:tabular-nums}
.tv-foot{display:flex;align-items:baseline;gap:1.2em;background:#fff;color:#0b1730;padding:.75em 2.2em;font-size:1.3em;white-space:nowrap;overflow:hidden}
.tv-foot b{font-weight:700;color:#1246ab}.tv-foot span{overflow:hidden;text-overflow:ellipsis}
.tv-flash{position:absolute;left:0;right:0;top:0;z-index:5;background:#fff;color:#0b1730;border-bottom:.4em solid #2e9e6b;padding:1.4em 2.2em;display:flex;align-items:baseline;gap:1.4em;animation:tv-drop 9s ease both}
.tv-flash b{font-family:var(--font-barlow-condensed),sans-serif;font-size:3.6em;font-weight:600;line-height:1}
.tv-flash span{font-size:1.7em;color:#33415f}
.tv-full{position:absolute;right:2.2em;bottom:4.4em;font:inherit;font-size:1.05em;font-weight:600;color:#0b1730;background:#fff;border:0;border-radius:.3em;padding:.6em 1.2em;cursor:pointer;transition:opacity .4s;z-index:6}
.tv-idle .tv-full{opacity:0;pointer-events:none}
.tv-loading{margin:auto;font-size:1.8em;color:#a9b9d8}
@keyframes tv-drop{0%{transform:translateY(-100%)}5%,90%{transform:none}100%{transform:translateY(-100%)}}
@media (max-aspect-ratio:1/1){.tv{position:static;min-height:100dvh;overflow:auto;font-size:clamp(9px,1.9vw,20px)}.tv-main{grid-template-columns:1fr}.tv-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tv-tr{grid-template-columns:1fr 1fr;padding:1em;max-height:none}.tv-th{display:none}}
@media (prefers-reduced-motion:reduce){.tv *{animation:none!important;transition:none!important}}
`;
