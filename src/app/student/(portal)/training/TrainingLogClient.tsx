"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowUpRight, CheckCircle2, Search, Trash2 } from "lucide-react";
import SessionForm, { type SavedSession } from "@/components/student/SessionForm";
import { trainingSessionTypeLabel } from "@/lib/training-session";
import { trainingHistory } from "./history";

type History = NonNullable<Awaited<ReturnType<typeof trainingHistory>>>;
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const smallButton = "inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-semibold text-zinc-100 hover:bg-white/5 disabled:opacity-40";

export default function TrainingLogClient({ initialHistory }: { initialHistory: History }) {
  const router = useRouter();
  const historyTitle = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<History | null>(null);
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<SavedSession | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const history = result ?? initialHistory;
  const busy = saving || pending;

  function afterSave(entry: SavedSession) {
    setSaved(entry);
    setError("");
    setQuery("");
    setResult(null);
    startTransition(() => router.refresh());
  }

  function search(term: string, page = 0) {
    setError("");
    setQuery(term);
    startTransition(async () => {
      try {
        const next = await trainingHistory(term, page);
        if (!next) {
          setError("Sign in again to view your log.");
          return;
        }
        setResult(next);
        historyTitle.current?.scrollIntoView?.({ block: "start" });
      } catch {
        setError("Couldn’t load your sessions. Try again.");
      }
    });
  }

  function remove(id: string, undo = false) {
    if (busy || (!undo && !confirm("Delete this training session?"))) return;
    setError("");
    startTransition(async () => {
      try {
        const res = await fetch("/api/student/training?id=" + encodeURIComponent(id), { method: "DELETE" });
        if (!res.ok && res.status !== 404) throw new Error("Delete failed");
        if (saved?.id === id) setSaved(null);
        if (result) {
          const page = result.entries.length === 1 && result.page > 0 ? result.page - 1 : result.page;
          search(result.query, page);
        }
        router.refresh();
      } catch {
        setError("Couldn’t delete the session. Try again.");
      }
    });
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 pb-8 text-white">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Training Log</h1>
        <Link href="/student/progress" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-zinc-300 hover:text-white">
          Progress <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <SessionForm
        latest={initialHistory.entries[0]}
        focusMove={initialHistory.focusMove}
        focusCue={initialHistory.focusCue}
        busy={busy}
        onSavingChange={setSaving}
        onSave={afterSave}
      />

      {saved && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-300/15 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="shrink-0" size={20} aria-hidden="true" />
          <div className="flex-1" role="status">
            <p className="font-semibold">Session saved{saved.milestone ? " · " + saved.milestone.label : ""}</p>
            <p>{trainingSessionTypeLabel(saved.sessionType)} · {saved.duration} min · {day.format(new Date(saved.date))}</p>
            {!initialHistory.focusMove && (
              <Link href="/student/practice" className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
                Pick my next focus <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
            {saved.skippedFocus && <p className="mt-1">Your focus changed. We saved the session without reps.</p>}
          </div>
          <button type="button" disabled={busy} onClick={() => remove(saved.id, true)} className="min-h-11 font-semibold text-emerald-200 underline underline-offset-4">Undo</button>
        </div>
      )}

      <section id="history" className="space-y-3 pt-2">
        <h2 className="scroll-mt-4 text-xl font-semibold tracking-tight" ref={historyTitle}>Session history</h2>
        <form role="search" onSubmit={(event) => { event.preventDefault(); search(query); }} className="flex gap-2">
          <input
            type="search" maxLength={100} aria-label="Search sessions" placeholder="Search techniques, notes, partners…"
            value={query} onChange={(event) => setQuery(event.target.value)}
            className="h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#101112] px-3 text-base placeholder:text-zinc-400 focus:border-white/50 focus:outline-none"
          />
          <button type="submit" disabled={busy} className={smallButton} aria-label="Search"><Search size={18} aria-hidden="true" /></button>
        </form>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {history.query && (
          <div className="flex items-center justify-between gap-2 text-sm text-zinc-300">
            <p className="break-all">Results for “{history.query}”</p>
            <button type="button" disabled={busy} onClick={() => search("")} className="min-h-11 shrink-0 text-white underline">Clear search</button>
          </div>
        )}
        {!history.entries.length ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-zinc-400">
            {history.query ? "No sessions match that search." : "Your first session will appear here."}
          </div>
        ) : (
          <ol className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900">
            {history.entries.map((entry) => (
              <li key={entry.id} className="flex gap-2 px-4 py-4 sm:px-5">
                <div className="min-w-0 flex-1 space-y-1 text-sm text-zinc-300 [overflow-wrap:anywhere]">
                  <time dateTime={entry.date} className="text-xs text-zinc-400">{day.format(new Date(entry.date))}</time>
                  <p className="text-base font-semibold text-white">{trainingSessionTypeLabel(entry.sessionType)} · {entry.duration} min</p>
                  {entry.focusMove && entry.focusReps !== null && <p className="text-emerald-300">{entry.focusMove} · {entry.focusReps} {entry.focusReps === 1 ? "rep" : "reps"}</p>}
                  {entry.techniques && <p>{entry.techniques}</p>}
                  {entry.partners && <p>With {entry.partners}</p>}
                  {(entry.rollsWon > 0 || entry.rollsLost > 0) && <p>Rolls · {entry.rollsWon} won · {entry.rollsLost} lost</p>}
                  {entry.notes && <p className="whitespace-pre-wrap pt-1 text-zinc-400">{entry.notes}</p>}
                </div>
                <button type="button" disabled={busy} onClick={() => remove(entry.id)} aria-label="Delete session" className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-red-400">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {(history.hasMore || history.page > 0) && (
          <nav aria-label="Session pages" className="flex items-center justify-between gap-2 pt-1">
            <button type="button" className={smallButton} disabled={busy || history.page === 0} onClick={() => search(history.query, history.page - 1)}>Newer</button>
            <span className="text-sm text-zinc-400">Page {history.page + 1}</span>
            <button type="button" className={smallButton} disabled={busy || !history.hasMore} onClick={() => search(history.query, history.page + 1)}>Older</button>
          </nav>
        )}
      </section>
    </div>
  );
}
