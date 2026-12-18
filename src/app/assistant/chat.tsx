"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Download, FileSpreadsheet, Globe, Mic, Plus, Printer, Square, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { renderDiagram, type DiagramValues } from "@/lib/shaft-diagrams";
import { storeDrawing } from "@/lib/store-diagrams";

type Attachment =
  | { kind: "diagram"; diagram: string; values: DiagramValues }
  | { kind: "store"; id: string; values: Record<string, string> }
  | { kind: "drawn"; title: string; svg: string; legend: Array<{ letter: string; label: string }>; notes: string[] }
  | { kind: "sheet"; index: number; name: string; sheets: number; rows: number }
  | { kind: "change"; index: number; productId: number; sku: string; name: string; changes: Array<{ field: string; from: string; to: string }>; state: "pending" | "done" | "cancelled" | "undone" };
type Turn = { id: number; role: "user" | "assistant"; text: string; sources: Array<{ title: string; url: string }>; attachments?: Attachment[] };
type Thread = { threadId: string; title: string; at: string };

const TECH_STARTERS = [
  "Show me how to measure a one-piece shaft",
  "Caps measure 1.188 and the joint is 3.62 across. What series is it?",
  "Transmission is 3 degrees down, shaft 6.5, pinion 2. Are my angles good?",
  "How many shafts have I built this week?",
];
const ADMIN_STARTERS = [
  "How many driveshafts were built this week, and by whom?",
  "What is the average time on each build this month?",
  "Which jobs are on hold, and why?",
  "Make an Excel file of every build this month",
  "How many 5-1310XU do we have, and at what price?",
];

const inline = (s: string, key: number) =>
  s.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong> : <span key={`${key}-${i}`}>{p}</span>
  );

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

/** Paragraphs, lists, bold and tables: what the assistant writes, without ever rendering its text as HTML. */
function Rich({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter(Boolean);
        if (lines.length >= 2 && lines.every((l) => l.trim().startsWith("|")) && /^[\s|:-]+$/.test(lines[1])) {
          const head = cells(lines[0]);
          const align = cells(lines[1]).map((c) => (c.endsWith(":") ? "text-right" : "text-left"));
          return (
            <div key={i} className="overflow-x-auto border border-ink-200 rounded-md">
              <table className="w-full text-[14.5px]">
                <thead>
                  <tr className="border-b-2 border-brand-600 text-ink-600">
                    {head.map((h, j) => (
                      <th key={j} className={cn("px-3 py-2 font-semibold whitespace-nowrap", align[j] || "text-left")}>
                        {inline(h, j)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.slice(2).map((l, r) => (
                    <tr key={r} className="border-t border-ink-200">
                      {cells(l).map((c, j) => (
                        <td key={j} className={cn("px-3 py-2 tabular-nums", align[j] || "text-left")}>
                          {inline(c, j)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (isList) {
          const ordered = /^\s*\d+[.)]/.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={cn("pl-5 space-y-1", ordered ? "list-decimal" : "list-disc")}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""), j)}</li>
              ))}
            </Tag>
          );
        }
        if (/^#{1,4}\s/.test(lines[0] || "")) {
          return (
            <p key={i} className="font-bold">
              {lines[0].replace(/^#{1,4}\s/, "")}
              {lines.slice(1).map((l, j) => (
                <span key={j} className="block font-normal">
                  {inline(l, j)}
                </span>
              ))}
            </p>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <span key={j}>
                {inline(l, j)}
                {j < lines.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** One of the shop's measuring drawings, with its notes; it can be saved or printed for the bench. */
function DiagramCard({ a }: { a: Extract<Attachment, { kind: "diagram" }> }) {
  const d = useMemo(() => renderDiagram(a.diagram, a.values), [a.diagram, a.values]);
  if (!d) return null;
  const page = () =>
    `<!doctype html><meta charset="utf-8"><title>${d.title}</title><body style="font-family:Arial,sans-serif;margin:24px;max-width:1000px"><h2 style="margin:0 0 4px">${d.title}</h2><p style="margin:0 0 12px;color:#555">Universal Driveshafts</p>${d.svg}<ol style="font-size:15px;line-height:1.5">${d.notes
      .map((n) => `<li>${n.replace(/[<>&]/g, "")}</li>`)
      .join("")}</ol></body>`;
  const save = () => {
    const url = URL.createObjectURL(new Blob([d.svg], { type: "image/svg+xml" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${d.id.replace(/_/g, "-")}.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(page());
    w.document.close();
    w.focus();
    w.print();
  };
  return (
    <figure className="mt-4 border border-ink-200 rounded-md overflow-hidden bg-white">
      <figcaption className="flex items-center gap-2 px-4 py-2.5 border-b-2 border-brand-600">
        <span className="font-[family-name:var(--font-display)] text-[19px] font-semibold leading-tight">{d.title}</span>
        <button type="button" onClick={print} className="ml-auto h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-ink-300 text-[13px] font-semibold hover:bg-ink-50 no-print">
          <Printer className="w-3.5 h-3.5" /> Print
        </button>
        <button type="button" onClick={save} className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-ink-300 text-[13px] font-semibold hover:bg-ink-50 no-print">
          <Download className="w-3.5 h-3.5" /> Save
        </button>
      </figcaption>
      {/* The markup comes from our own drawing code; every value in it is escaped there. */}
      <div className="p-2 sm:p-3" dangerouslySetInnerHTML={{ __html: d.svg }} />
      <ol className="px-4 pb-4 pl-9 list-decimal space-y-1 text-[14.5px] text-ink-700">
        {d.notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ol>
    </figure>
  );
}

const plain = (s: string) => s.replace(/[<>&"]/g, "");

/** A drawing shown as an image, with its letters explained beside it. Used for the store's drawings and for the assistant's own. */
function DrawingCard({
  title,
  src,
  legend,
  values = {},
  notes = [],
  file,
  byAssistant = false,
}: {
  title: string;
  src: string;
  legend: Array<{ letter: string; label: string }>;
  values?: Record<string, string>;
  notes?: string[];
  file: string;
  byAssistant?: boolean;
}) {
  const caption = byAssistant
    ? "Drawn by the assistant for this question. Not to scale: check it against the part before you cut or order."
    : "The store's own drawing. Not to scale: measure the old part, or the mating part.";
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const abs = src.startsWith("data:") ? src : new URL(src, window.location.origin).href;
    w.document.write(
      `<!doctype html><meta charset="utf-8"><title>${plain(title)}</title><body style="font-family:Arial,sans-serif;margin:24px;max-width:1000px"><h2 style="margin:0 0 4px">${plain(title)}</h2><p style="margin:0 0 12px;color:#555">Universal Driveshafts</p><img src="${abs}" style="width:100%" onload="setTimeout(function(){window.print()},150)"><table style="margin-top:14px;border-collapse:collapse;font-size:15px">${legend
        .map((l) => `<tr><td style="padding:4px 12px 4px 0;font-weight:bold;color:#1246AB">${plain(l.letter)}</td><td style="padding:4px 18px 4px 0">${plain(l.label)}</td><td style="padding:4px 0;border-bottom:1px solid #999;min-width:160px;font-weight:bold">${plain(values[l.letter] || "")}</td></tr>`)
        .join("")}</table><ol>${notes.map((n) => `<li>${plain(n)}</li>`).join("")}</ol><p style="color:#777;font-size:12px">${caption}</p></body>`
    );
    w.document.close();
  };
  return (
    <figure className="mt-4 border border-ink-200 rounded-md overflow-hidden bg-white">
      <figcaption className="flex items-center gap-2 px-4 py-2.5 border-b-2 border-brand-600">
        <span className="font-[family-name:var(--font-display)] text-[19px] font-semibold leading-tight">{title}</span>
        <button type="button" onClick={print} className="ml-auto h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-ink-300 text-[13px] font-semibold hover:bg-ink-50 no-print">
          <Printer className="w-3.5 h-3.5" /> Print
        </button>
        <a href={src} download={file} className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-ink-300 text-[13px] font-semibold hover:bg-ink-50 no-print">
          <Download className="w-3.5 h-3.5" /> Save
        </a>
      </figcaption>
      {/* Shown as an image, so nothing inside the drawing can run in the page. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={title} className="block w-full h-auto p-2 sm:p-3" />
      {legend.length > 0 && (
        <ul className="px-4 pb-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 text-[14.5px] text-ink-800">
          {legend.map((l) => (
            <li key={l.letter} className="flex items-baseline gap-2">
              <span className="w-6 h-6 shrink-0 rounded-full border-[1.5px] border-brand-600 text-brand-600 text-[12.5px] font-bold inline-flex items-center justify-center self-center">{l.letter}</span>
              <span className="min-w-0">{l.label}</span>
              {values[l.letter] && <span className="ml-auto font-bold tabular-nums whitespace-nowrap">{values[l.letter]}</span>}
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ol className="px-4 pb-3 pl-9 list-decimal space-y-1 text-[14.5px] text-ink-700">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ol>
      )}
      <p className="px-4 pb-3 text-[12.5px] text-ink-500">{caption}</p>
    </figure>
  );
}

function StoreCard({ a }: { a: Extract<Attachment, { kind: "store" }> }) {
  const d = storeDrawing(a.id);
  if (!d) return null;
  return <DrawingCard title={d.title} src={d.src} legend={d.legend} values={a.values} file={`${a.id.replace(/[^a-z0-9]+/gi, "-")}.svg`} />;
}

function DrawnCard({ a }: { a: Extract<Attachment, { kind: "drawn" }> }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(a.svg)}`, [a.svg]);
  return <DrawingCard title={a.title} src={src} legend={a.legend} notes={a.notes} file="drawing.svg" byAssistant />;
}

type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** What the browser can read aloud: the answer without its Markdown marks. */
function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/[*_#`>|]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1600);
}

/** A change to the store that waits for the administrator's click. Nothing is written before Confirm. */
function ChangeCard({ a, messageId }: { a: Extract<Attachment, { kind: "change" }>; messageId: number }) {
  const [now, setNow] = useState(a);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (action: "confirm" | "cancel" | "undo") => {
    setBusy(true);
    setError("");
    const res = await fetch("/api/assistant/change", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId, index: a.index, action }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok && d.attachment) setNow(d.attachment);
    else setError(d.error || "The store did not answer. Nothing was changed.");
    setBusy(false);
  };
  const title = { pending: "Change waiting for you", done: "Changed in the store", cancelled: "Cancelled, nothing changed", undone: "Undone, the store is as it was" }[now.state];
  return (
    <div className={cn("mt-4 border rounded-md bg-white overflow-hidden", now.state === "pending" ? "border-amber-400" : "border-ink-200")}>
      <div className={cn("px-4 py-2.5 border-b-2", now.state === "pending" ? "border-amber-400" : now.state === "done" ? "border-emerald-600" : "border-ink-300")}>
        <p className="font-[family-name:var(--font-display)] text-[19px] font-semibold leading-tight">{title}</p>
        <p className="text-[14px] text-ink-600 truncate">
          <span className="font-semibold text-ink-900">{now.sku}</span> {now.name}
        </p>
      </div>
      <table className="w-full text-[14.5px]">
        <tbody>
          {now.changes.map((c, i) => (
            <tr key={i} className="border-b border-ink-100 last:border-0">
              <td className="px-4 py-2 text-ink-600">{c.field}</td>
              <td className="px-2 py-2 tabular-nums text-ink-500 line-through decoration-ink-300">{c.from}</td>
              <td className="px-4 py-2 tabular-nums font-bold">{c.to}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {messageId > 0 && (now.state === "pending" || now.state === "done") && (
        <div className="px-4 py-3 border-t border-ink-200 flex flex-wrap items-center gap-2 no-print">
          {now.state === "pending" ? (
            <>
              <button type="button" disabled={busy} onClick={() => act("confirm")} className="h-10 px-4 rounded-md bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-50">
                {busy ? "Saving…" : "Confirm change"}
              </button>
              <button type="button" disabled={busy} onClick={() => act("cancel")} className="h-10 px-4 rounded-md border border-ink-300 font-semibold hover:bg-ink-50 disabled:opacity-50">
                Cancel
              </button>
              <span className="text-[13px] text-ink-500">The store saves a backup of this product first.</span>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => act("undo")} className="h-10 px-4 rounded-md border border-ink-300 font-semibold hover:bg-ink-50 disabled:opacity-50">
              {busy ? "Undoing…" : "Undo this change"}
            </button>
          )}
        </div>
      )}
      {error && <p className="px-4 pb-3 text-sm text-rose-600">{error}</p>}
    </div>
  );
}

function SheetCard({ a, messageId }: { a: Extract<Attachment, { kind: "sheet" }>; messageId: number }) {
  return (
    <a
      href={`/api/assistant/file?m=${messageId}&i=${a.index}`}
      className="mt-4 flex items-center gap-3 border border-ink-200 rounded-md px-4 py-3 bg-white hover:border-brand-500"
    >
      <FileSpreadsheet className="w-6 h-6 text-emerald-700 shrink-0" />
      <span className="min-w-0">
        <span className="block font-semibold truncate">{a.name}</span>
        <span className="block text-[13.5px] text-ink-500">
          Excel file, {a.rows} {a.rows === 1 ? "row" : "rows"}
          {a.sheets > 1 ? ` on ${a.sheets} sheets` : ""}
        </span>
      </span>
      <span className="ml-auto inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand-600">
        <Download className="w-4 h-4" /> Download
      </span>
    </a>
  );
}

export function AssistantChat({ firstName, admin = false }: { firstName: string; admin?: boolean }) {
  const [state, setState] = useState<{ enabled: boolean; ready: boolean } | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadId, setThreadId] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const [listening, setListening] = useState(false);
  const [aloud, setAloud] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const aloudRef = useRef(false);

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser is only known after mount
    setCanListen(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    setAloud(window.localStorage.getItem("assistant-aloud") === "1");
    return () => {
      rec.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    aloudRef.current = aloud;
  }, [aloud]);

  const say = (text: string) => {
    if (!aloudRef.current || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(speakable(text));
    u.lang = "en-US";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };
  const toggleAloud = () => {
    const next = !aloud;
    setAloud(next);
    window.localStorage.setItem("assistant-aloud", next ? "1" : "0");
    if (!next) window.speechSynthesis?.cancel();
  };
  const talk = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as Record<string, new () => Recognition>;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language?.startsWith("es") ? "es-US" : "en-US";
    r.interimResults = true;
    r.continuous = false;
    const before = input.trim();
    r.onresult = (e) => {
      let heard = "";
      for (let i = 0; i < e.results.length; i++) heard += e.results[i][0].transcript;
      setInput([before, heard.trim()].filter(Boolean).join(" "));
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    window.speechSynthesis?.cancel();
    setListening(true);
    r.start();
  };
  const starters = admin ? ADMIN_STARTERS : TECH_STARTERS;

  const load = useCallback(async (thread?: string) => {
    const res = await fetch(`/api/assistant${thread ? `?thread=${thread}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setState({ enabled: data.enabled, ready: data.ready });
    setThreads(data.threads || []);
    if (thread) setTurns(data.turns || []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch resolves
    load();
  }, [load]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setError("");
    setInput("");
    setBusy(true);
    setTurns((t) => [...t, { id: -Date.now(), role: "user", text: message, sources: [] }]);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, threadId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The assistant could not answer just now.");
      setThreadId(data.threadId);
      setTurns((t) => [...t, data.turn]);
      say(String(data.turn?.text || ""));
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The assistant could not answer just now.");
    } finally {
      setBusy(false);
    }
  };

  const openThread = (id: string) => {
    setThreadId(id);
    setError("");
    load(id);
  };
  const newChat = () => {
    setThreadId("");
    setTurns([]);
    setError("");
  };

  if (state && !state.enabled) {
    return (
      <div className="rounded-md bg-white border border-ink-200 p-8">
        <p className="text-lg font-semibold">The assistant is not switched on yet</p>
        <p className="text-ink-500 mt-1">{admin ? "Switch it on and add the Claude API key in Settings, under Assistant." : "The admin switches it on in Settings."}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <button
          type="button"
          onClick={newChat}
          className="w-full flex items-center gap-2 h-10 px-3.5 rounded-md bg-brand-600 text-white text-[14.5px] font-semibold hover:bg-brand-700"
        >
          <Plus className="w-4 h-4" /> New question
        </button>
        {threads.length > 0 && <p className="mt-5 mb-1 px-1 text-[13px] text-ink-500">Earlier questions</p>}
        {threads.map((t) => (
          <button
            key={t.threadId}
            type="button"
            onClick={() => openThread(t.threadId)}
            className={cn(
              "w-full text-left px-3 py-2 text-[14px] truncate border-l-[3px]",
              t.threadId === threadId ? "border-signal-500 bg-white font-semibold" : "border-transparent text-ink-600 hover:bg-white"
            )}
          >
            {t.title}
          </button>
        ))}
      </aside>

      <section className="rounded-md bg-white border border-ink-200 flex flex-col min-h-[70dvh]">
        <div className="flex-1 p-4 sm:p-6 space-y-6">
          {turns.length === 0 && (
            <div className="py-4 max-w-2xl">
              <h2>What are you working on, {firstName}?</h2>
              <p className="text-ink-500 mt-1.5">
                {admin
                  ? "Ask about the shop's numbers, a job, or any driveshaft question. It reads the records, draws the measuring sheets and makes Excel files."
                  : "Ask about any driveshaft job. It shows measuring drawings and knows the shop's u-joint chart. English or Spanish."}
              </p>
              <div className="mt-5 border border-ink-200 rounded-md divide-y divide-ink-200">
                {starters.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    disabled={busy || (state ? !state.ready : false)}
                    className="block w-full text-left px-4 py-3 text-[15px] text-ink-800 hover:bg-ink-50 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((t) =>
            t.role === "user" ? (
              <div key={t.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-md bg-brand-600 text-white px-4 py-2.5 text-[15.5px] whitespace-pre-wrap">{t.text}</p>
              </div>
            ) : (
              <div key={t.id} className="border-l-[3px] border-ink-200 pl-4 text-[15.5px] leading-relaxed text-ink-900 min-w-0">
                <Rich text={t.text} />
                {(t.attachments || []).map((a, i) =>
                  a.kind === "diagram" ? (
                    <DiagramCard key={i} a={a} />
                  ) : a.kind === "store" ? (
                    <StoreCard key={i} a={a} />
                  ) : a.kind === "drawn" ? (
                    <DrawnCard key={i} a={a} />
                  ) : a.kind === "change" ? (
                    <ChangeCard key={i} a={a} messageId={t.id} />
                  ) : (
                    <SheetCard key={i} a={a} messageId={t.id} />
                  )
                )}
                {t.sources.length > 0 && (
                  <div className="mt-3 text-[13.5px] text-ink-500">
                    <span className="inline-flex items-center gap-1.5 mr-2">
                      <Globe className="w-3.5 h-3.5" /> Looked up on:
                    </span>
                    {t.sources.map((s, i) => (
                      <span key={s.url}>
                        {i > 0 && ", "}
                        <a href={s.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                          {s.title}
                        </a>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
          {busy && <p className="border-l-[3px] border-brand-600 pl-4 text-ink-500 animate-pulse">Working on it. Reading records or looking something up can take a minute.</p>}
          {error && <p className="rounded-md bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">{error}</p>}
          {state && state.enabled && !state.ready && (
            <p className="rounded-md bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              The assistant has no API key yet. {admin ? "Add it in Settings, under Assistant." : "The admin adds it in Settings."}
            </p>
          )}
          <div ref={end} />
        </div>

        <form
          className="border-t border-ink-200 p-3 sm:p-4 flex items-end gap-2 no-print"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder={admin ? "Ask about builds, times, a job, or a driveshaft question" : "Ask about a u-joint, a measurement, a vibration"}
            className="flex-1 resize-none rounded-md border border-ink-300 px-4 py-3 text-[15.5px] outline-none focus:border-brand-500 max-h-40"
          />
          <button
            type="button"
            onClick={toggleAloud}
            aria-pressed={aloud}
            title={aloud ? "Answers are read aloud. Tap to stop." : "Read answers aloud"}
            aria-label={aloud ? "Stop reading answers aloud" : "Read answers aloud"}
            className={cn("h-12 w-12 shrink-0 rounded-md border flex items-center justify-center", aloud ? "border-brand-600 bg-brand-50 text-brand-700" : "border-ink-300 text-ink-600 hover:bg-ink-50")}
          >
            {aloud ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          {canListen && (
            <button
              type="button"
              onClick={talk}
              title={listening ? "Stop listening" : "Ask by voice"}
              aria-label={listening ? "Stop listening" : "Ask by voice"}
              className={cn("h-12 w-12 shrink-0 rounded-md border flex items-center justify-center", listening ? "border-signal-500 bg-signal-500 text-white" : "border-ink-300 text-ink-600 hover:bg-ink-50")}
            >
              {listening ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="h-12 w-12 shrink-0 rounded-md bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 disabled:opacity-40"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </form>
      </section>
    </div>
  );
}
