"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Globe, MessageSquarePlus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type Turn = { id: number; role: "user" | "assistant"; text: string; sources: Array<{ title: string; url: string }> };
type Thread = { threadId: string; title: string; at: string };

const STARTERS = [
  "How do I tell a 1310 from a 1330 u-joint?",
  "Caps measure 1.188 and the joint is 3.62 across. What series is it?",
  "How do I check phasing on a two-piece shaft?",
  "Customer has a vibration at 60 mph after a lift kit. Where do I start?",
];

/** Bold, lists and paragraphs — enough for the short answers the assistant gives, without rendering HTML. */
function Rich({ text }: { text: string }) {
  const bold = (s: string, key: number) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
      p.startsWith("**") && p.endsWith("**") ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong> : <span key={`${key}-${i}`}>{p}</span>
    );
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="space-y-2.5">
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter(Boolean);
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (isList) {
          const ordered = /^\s*\d+[.)]/.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={cn("pl-5 space-y-1", ordered ? "list-decimal" : "list-disc")}>
              {lines.map((l, j) => (
                <li key={j}>{bold(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""), j)}</li>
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
                  {bold(l, j)}
                </span>
              ))}
            </p>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <span key={j}>
                {bold(l, j)}
                {j < lines.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function AssistantChat({ firstName }: { firstName: string }) {
  const [state, setState] = useState<{ enabled: boolean; ready: boolean } | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadId, setThreadId] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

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
      <div className="rounded-2xl bg-white border border-ink-200 p-8 text-center">
        <Sparkles className="w-8 h-8 mx-auto text-brand-600" />
        <p className="mt-3 text-lg font-bold">The assistant is not switched on yet</p>
        <p className="text-sm text-ink-500 mt-1">The admin turns it on in Settings.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="hidden lg:block space-y-2">
        <button
          type="button"
          onClick={newChat}
          className="w-full flex items-center gap-2 h-11 px-4 rounded-xl bg-ink-950 text-white text-sm font-semibold hover:bg-ink-900"
        >
          <MessageSquarePlus className="w-4 h-4" /> New question
        </button>
        {threads.map((t) => (
          <button
            key={t.threadId}
            type="button"
            onClick={() => openThread(t.threadId)}
            className={cn(
              "w-full text-left px-3 py-2 rounded-lg text-[13px] truncate",
              t.threadId === threadId ? "bg-white border border-ink-200 font-semibold" : "text-ink-600 hover:bg-white"
            )}
          >
            {t.title}
          </button>
        ))}
      </aside>

      <section className="rounded-2xl bg-white border border-ink-200 flex flex-col min-h-[70dvh]">
        <div className="flex-1 p-4 sm:p-6 space-y-5">
          {turns.length === 0 && (
            <div className="py-6 text-center">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-600 to-violet-500 flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <h2 className="mt-4 text-xl font-bold tracking-tight">What are you working on, {firstName}?</h2>
              <p className="text-sm text-ink-500 mt-1">Ask about any driveshaft job. English or Spanish.</p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2 text-left max-w-2xl mx-auto">
                {STARTERS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    disabled={busy || (state ? !state.ready : false)}
                    className="rounded-xl border border-ink-200 px-4 py-3 text-sm text-ink-700 hover:border-brand-400 hover:bg-brand-50 disabled:opacity-50"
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
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 text-white px-4 py-2.5 text-[15px] whitespace-pre-wrap">{t.text}</p>
              </div>
            ) : (
              <div key={t.id} className="flex gap-3">
                <div className="w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br from-brand-600 to-violet-500 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0 flex-1 text-[15px] leading-relaxed text-ink-900">
                  <Rich text={t.text} />
                  {t.sources.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.sources.map((s) => (
                        <a
                          key={s.url}
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 max-w-full rounded-full border border-ink-200 px-3 py-1 text-[12px] text-ink-600 hover:bg-ink-50"
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[16rem]">{s.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}
          {busy && (
            <div className="flex gap-3 items-center text-sm text-ink-500">
              <div className="w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br from-brand-600 to-violet-500 flex items-center justify-center animate-pulse">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              Working on it. A lookup can take a minute.
            </div>
          )}
          {error && <p className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">{error}</p>}
          {state && state.enabled && !state.ready && (
            <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              The assistant has no API key yet. The admin adds it in Settings.
            </p>
          )}
          <div ref={end} />
        </div>

        <form
          className="border-t border-ink-200 p-3 sm:p-4 flex items-end gap-2"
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
            placeholder="Ask about a u-joint, a measurement, a vibration…"
            className="flex-1 resize-none rounded-xl border border-ink-300 px-4 py-3 text-[15px] outline-none focus:border-brand-500 max-h-40"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="h-12 w-12 shrink-0 rounded-xl bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 disabled:opacity-40"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </form>
      </section>
    </div>
  );
}
