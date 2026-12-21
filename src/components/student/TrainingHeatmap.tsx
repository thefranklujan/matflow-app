"use client";

import { computeStreaks } from "@/lib/streaks";
import { dayLabel, dayOffset, trainingWeek } from "@/lib/student-calendar";
import { useToday } from "./useToday";

export default function TrainingHeatmap({ dates }: { dates: string[] }) {
  const today = useToday();
  if (!today) return <div className="mt-4 h-64" aria-busy="true" />;
  const days = dates.filter(d => d <= today);
  const { current, longest } = computeStreaks(days, today);
  const start = dayOffset(today, -89);
  const counts = new Map<string, number>();
  for (const d of days) if (d >= start) counts.set(d, (counts.get(d) ?? 0) + 1);
  const firstWeek = trainingWeek(start);
  const offset = firstWeek.indexOf(start);
  const columns = Math.ceil((90 + offset) / 7);

  return (
    <section className="mt-4 rounded-2xl border border-white/10 bg-[#191a1d] p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-white">Last 90 days</h2>
        <p className="text-sm text-zinc-300">{counts.size} {counts.size === 1 ? "day" : "days"} on the mat</p>
      </div>
      <div className="flex items-stretch gap-3" aria-hidden>
        <div className="grid grid-rows-7 text-xs text-zinc-400">
          {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => <span key={i} className="self-center">{d}</span>)}
        </div>
        <div className="grid flex-1 grid-flow-col grid-rows-7 gap-1 sm:gap-1.5" style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}>
          {Array.from({ length: columns * 7 }, (_, i) => {
            if (i < offset || i >= offset + 90) return <div key={i} />;
            const day = dayOffset(start, i - offset);
            const count = counts.get(day) ?? 0;
            return <div key={i} title={dayLabel(day) + " · " + count + (count === 1 ? " session" : " sessions")}
              className={"h-4 rounded-[3px] sm:h-5 " + (count > 1 ? "bg-emerald-200" : count ? "bg-emerald-500" : "bg-zinc-700/70") +
                (day === today ? " ring-1 ring-white ring-offset-1 ring-offset-zinc-900" : "")} />;
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-4 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-emerald-500" />1 session</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-emerald-200" />2+ sessions</span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-2 border-t border-white/10 pt-5">
        {[["Current streak", current], ["Best streak", longest]].map(([label, n]) => (
          <div key={label}>
            <dt className="text-sm text-zinc-400">{label}</dt>
            <dd className="mt-1 text-xl font-semibold text-white">{n} {n === 1 ? "day" : "days"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
