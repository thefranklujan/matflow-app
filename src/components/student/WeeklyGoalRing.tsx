"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil } from "lucide-react";
import { trainingWeek } from "@/lib/student-calendar";
import { useToday } from "./useToday";

export default function WeeklyGoalRing({ dates, goal }: { dates: string[]; goal: number }) {
  const today = useToday();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const week = today ? trainingWeek(today) : [];
  const current = dates.filter(d => week.includes(d) && d <= today).length;
  const percent = Math.min(100, 100 * current / Math.max(1, goal));

  async function save(value: number) {
    setSaving(true);
    setError(false);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ weeklyGoal: value }),
      });
      if (!res.ok) throw new Error();
      setEditing(false);
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#191a1d] p-5" aria-label="Weekly goal">
      <div className="flex items-center gap-5">
        <div className="relative size-20 shrink-0">
          <svg viewBox="0 0 80 80" className="-rotate-90" fill="none" strokeWidth={7} aria-hidden>
            <circle cx="40" cy="40" r="35" stroke="#323439" />
            <circle cx="40" cy="40" r="35" stroke="#6ee7bc" pathLength="100" strokeLinecap="round"
              strokeDasharray={percent + " 100"} opacity={percent ? 1 : 0} />
          </svg>
          <span className="absolute inset-0 grid place-content-center text-xl font-bold tracking-tight text-white tabular-nums">
            {today ? current + "/" + goal : "–"}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold tracking-tight text-white">Weekly goal</h2>
          <p className="mt-1 text-sm text-zinc-400">{current >= goal ? "Goal reached" : goal + (goal === 1 ? " session" : " sessions") + " · Mon–Sun"}</p>
        </div>
        <button type="button" aria-label="Edit weekly goal" aria-expanded={editing} onClick={() => { setEditing(!editing); setError(false); }}
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-white/10">
          {editing ? <Check size={18} /> : <Pencil size={16} />}
        </button>
      </div>
      {editing && (
        <fieldset disabled={saving} className="mt-4 border-t border-white/10 pt-3">
          <legend className="sr-only">Sessions per week</legend>
          <p className="mb-2 text-sm text-zinc-300">Choose your weekly session goal</p>
          <div className="grid grid-cols-7 gap-1">
            {[1, 2, 3, 4, 5, 6, 7].map(n => (
              <button key={n} type="button" aria-pressed={n === goal} onClick={() => save(n)}
                className={"min-h-11 rounded-lg text-sm font-bold " + (n === goal ? "bg-emerald-300 text-black" : "bg-white/5 hover:bg-white/10")}>{n}</button>
            ))}
          </div>
          {error && <p className="mt-2 text-sm text-red-300" role="alert">Couldn’t save your goal. Try again.</p>}
        </fieldset>
      )}
    </section>
  );
}
