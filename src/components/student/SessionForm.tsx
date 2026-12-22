"use client";

import { useRef, useState } from "react";
import { localToday } from "@/lib/student-calendar";
import { useToday } from "./useToday";
import { ChevronDown, Plus, Target } from "lucide-react";
import { SESSION_LIMITS, TRAINING_TYPES, trainingSessionType } from "@/lib/training-session";

const field = "mt-1.5 block h-12 w-full min-w-0 max-w-full rounded-xl border border-white/15 bg-[#101112] px-3 text-base font-medium text-white [color-scheme:dark] placeholder:text-zinc-500 focus:border-white/50 focus:outline-none";

export interface SavedSession {
  id: string;
  date: string;
  duration: number;
  sessionType: string;
  milestone: { label: string } | null;
  skippedFocus: boolean;
}

interface Props {
  latest?: { sessionType: string; duration: number };
  focusMove: string | null;
  focusCue: string | null;
  busy: boolean;
  onSave: (session: SavedSession) => void;
  onSavingChange: (saving: boolean) => void;
}

export default function SessionForm({ latest, focusMove, focusCue, busy, onSave, onSavingChange }: Props) {
  const today = useToday();
  const [date, setDate] = useState<string | null>(null);
  const [sessionType, setSessionType] = useState(trainingSessionType(latest?.sessionType ?? "")?.value ?? "gi");
  const [duration, setDuration] = useState(String(latest && latest.duration > 0 && latest.duration <= SESSION_LIMITS.duration ? latest.duration : 60));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const reps = fields.get("reps");
    const session = {
      date: date ?? localToday(), duration: Number(duration), sessionType,
      techniques: fields.get("techniques"), partners: fields.get("partners"), notes: fields.get("notes"),
      rollsWon: Number(fields.get("rollsWon")), rollsLost: Number(fields.get("rollsLost")),
      ...(focusMove && reps ? { focusMove, focusReps: Number(reps) } : {}),
    };
    setSaving(true);
    onSavingChange(true);
    setError("");
    try {
      // Reuse the key when a reply was lost. An edited form is a new submission.
      const payload = JSON.stringify(session);
      if (attempt.current?.payload !== payload) {
        attempt.current = { payload, id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-") };
      }
      const res = await fetch("/api/student/training", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...session, requestId: attempt.current.id }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(res.status === 401 ? "Sign in again to save this session." : result.error || "Could not save. Try again.");
        return;
      }
      if (!result.id) throw new Error("Incomplete reply");
      attempt.current = null;
      form.reset();
      form.querySelector("details")?.removeAttribute("open");
      setDate(null);
      onSave({ ...result, skippedFocus: session.focusReps != null && result.focusReps == null });
    } catch {
      setError("Couldn’t confirm the save. Check your connection and try again.");
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-zinc-900 p-4 sm:p-6">
      <fieldset disabled={saving || !today} className="min-w-0 space-y-4 text-sm font-medium text-zinc-300">
        <legend className="mb-4"><h2 className="text-xl font-semibold tracking-tight text-white">Log a session</h2></legend>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3 sm:grid-cols-[1.2fr_1fr_7rem]">
          <label className="col-span-2 min-w-0 sm:col-span-1">Date
            <input type="date" value={date ?? today} max={today} onChange={(e) => setDate(e.target.value)} required className={field} />
          </label>
          <label className="min-w-0">Session type
            <select value={sessionType} onChange={(e) => setSessionType(e.target.value)} className={field}>
              {TRAINING_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
          <label className="min-w-0">Minutes
            <input type="number" inputMode="numeric" min={1} max={SESSION_LIMITS.duration} required value={duration} onChange={(e) => setDuration(e.target.value)} className={field} />
          </label>
        </div>

        {focusMove && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-300/5 p-3" key={focusMove}>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-300"><Target size={14} /> Current focus</p>
              <p className="mt-1 text-base font-semibold text-white">{focusMove}</p>
              {focusCue && <p className="mt-0.5 text-sm font-normal text-zinc-300">{focusCue}</p>}
            </div>
            <label className="w-28 shrink-0">Reps
              <input name="reps" type="number" inputMode="numeric" min={0} max={SESSION_LIMITS.reps} placeholder="Optional" className={field} />
            </label>
          </div>
        )}

        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-zinc-200 hover:text-white [&::-webkit-details-marker]:hidden">
            More details <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-2 grid gap-3">
            <label>Techniques drilled
              <input name="techniques" maxLength={SESSION_LIMITS.techniques} placeholder="Knee slice, half guard sweep" className={field} />
            </label>
            <label>Training partners
              <input name="partners" maxLength={SESSION_LIMITS.partners} placeholder="Names" className={field} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>Rolls won
                <input name="rollsWon" type="number" inputMode="numeric" min={0} max={SESSION_LIMITS.rolls} placeholder="0" className={field} />
              </label>
              <label>Rolls lost
                <input name="rollsLost" type="number" inputMode="numeric" min={0} max={SESSION_LIMITS.rolls} placeholder="0" className={field} />
              </label>
            </div>
            <label>Notes
              <textarea name="notes" maxLength={SESSION_LIMITS.notes} rows={3} placeholder="What clicked? What will you try next?" className={field + " h-auto min-h-24 py-3"} />
            </label>
          </div>
        </details>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button type="submit" disabled={busy || !today} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#dc2626] px-4 text-base font-semibold text-white transition hover:bg-red-700 disabled:opacity-60">
          <Plus size={19} aria-hidden="true" />{saving ? "Saving…" : "Save session"}
        </button>
      </fieldset>
    </form>
  );
}
