"use client";

import { useState, useMemo, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Sunrise, Sun, Sunset, Trash2, Eye, EyeOff } from "lucide-react";

interface PlanRow {
  date: string;
  morning: boolean;
  noon: boolean;
  afternoon: boolean;
  gym: string | null;
}

interface FriendPlanRow extends Omit<PlanRow, "gym"> {
  friendName: string;
}

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TrainingPlanClient({
  initialDay, membership, sharing, hasConsent, initialPlans, friendPlans, initialSessions,
}: {
  initialDay: string;
  membership: { id: string; gymName: string } | null;
  sharing: boolean;
  hasConsent: boolean;
  initialPlans: PlanRow[];
  friendPlans: FriendPlanRow[];
  initialSessions: { date: string; plannerId: string | null }[];
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [sessions, setSessions] = useState(initialSessions);
  const [error, setError] = useState("");
  const requests = useRef(new Map<string, string>());
  const [plans, setPlans] = useState<Record<string, PlanRow>>(() => {
    const m: Record<string, PlanRow> = {};
    for (const p of initialPlans) m[p.date] = p;
    return m;
  });
  // Match server markup on hydration, then use the student's local calendar.
  const [today, setToday] = useState(() => new Date(initialDay + "T00:00:00"));
  useEffect(() => {
    const updateDay = () => setToday(new Date());
    updateDay();
    window.addEventListener("focus", updateDay);
    return () => window.removeEventListener("focus", updateDay);
  }, []);
  const [month, setCursor] = useState<Date | null>(null);
  const cursor = month ?? today;
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);

  const todayKey = dateKey(today);
  function isSameDay(a: Date, b: Date) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function isPast(d: Date) {
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return d < t;
  }

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const startWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr: (Date | null)[] = [];
    for (let i = 0; i < startWeekday; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [cursor]);

  // Group friend plans by date for the calendar overlay
  const friendsByDate = useMemo(() => {
    const m = new Map<string, FriendPlanRow[]>();
    if (sharing) {
      for (const fp of friendPlans) {
        if (!m.has(fp.date)) m.set(fp.date, []);
        m.get(fp.date)!.push(fp);
      }
    }
    return m;
  }, [friendPlans, sharing]);

  const selKey = selectedDate ? dateKey(selectedDate) : null;
  const selPlan = selKey ? plans[selKey] : undefined;
  const [draftMorning, setDraftMorning] = useState(false);
  const [draftNoon, setDraftNoon] = useState(false);
  const [draftAfternoon, setDraftAfternoon] = useState(false);
  const [draftGym, setDraftGym] = useState("");

  // Sync draft when selecting a new date
  useEffect(() => {
    if (selPlan) {
      setDraftMorning(selPlan.morning);
      setDraftNoon(selPlan.noon);
      setDraftAfternoon(selPlan.afternoon);
      setDraftGym(selPlan.gym || "");
    } else {
      setDraftMorning(false);
      setDraftNoon(false);
      setDraftAfternoon(false);
      setDraftGym("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey]);

  async function save(action: () => Promise<void>, message: string) {
    if (saving || refreshing) return;
    setSaving(true);
    setError("");
    try {
      await action();
    } catch {
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  function saveDraft() {
    if (!selKey) return;
    const plan = {
      date: selKey, morning: draftMorning, noon: draftNoon, afternoon: draftAfternoon,
      gym: draftGym.trim() || null,
    };
    if (!plan.morning && !plan.noon && !plan.afternoon) {
      setError("Choose a time block or clear this day.");
      return;
    }
    return save(async () => {
      const res = await fetch("/api/student/training-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan),
      });
      if (!res.ok) throw new Error();
      setPlans((prev) => ({ ...prev, [selKey]: plan }));
      setSelectedDate(null);
      router.refresh();
    }, "Couldn’t save this day. Please try again.");
  }

  function deletePlanByDate(date: string) {
    return save(async () => {
      const res = await fetch(`/api/student/training-plan?date=${date}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setPlans((prev) => {
        const next = { ...prev };
        delete next[date];
        return next;
      });
      if (selKey === date) setSelectedDate(null);
      router.refresh();
    }, "Couldn’t clear this day. Please try again.");
  }

  function markComplete(date: string) {
    return save(async () => {
      // Reuse this action's identifier if the server committed but its response was lost.
      const requestId = requests.current.get(date) ?? crypto.randomUUID();
      requests.current.set(date, requestId);
      const res = await fetch("/api/student/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, duration: 60, sessionType: "class", source: "planner", requestId }),
      });
      if (!res.ok) throw new Error();
      const { id } = await res.json();
      if (typeof id !== "string" || !id) throw new Error();
      requests.current.delete(date);
      setSessions((prev) => [...prev, { date, plannerId: id }]);
      router.refresh();
    }, "Couldn’t confirm this session. Tap Log 60 min to retry.");
  }

  function unmarkComplete(plannerId: string) {
    return save(async () => {
      const res = await fetch(`/api/student/training?id=${encodeURIComponent(plannerId)}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error();
      setSessions((prev) => prev.filter((s) => s.plannerId !== plannerId));
      router.refresh();
    }, "Couldn’t undo this session. Please try again.");
  }

  function toggleVisibility() {
    return save(async () => {
      const res = await fetch("/api/student/visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharing: !hasConsent, memberId: membership?.id }),
      });
      if (!res.ok) throw new Error();
      startTransition(() => router.refresh());
    }, "Couldn’t confirm your sharing settings. Reload and try again.");
  }

  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  // Build a unified timeline keyed by date. Each entry holds my plan (if any)
  // and any friend plans on that date. Days I'm training AND friend-only days
  // both show up, sorted ascending.
  const unifiedDays = useMemo(() => {
    const byDate = new Map<string, { date: string; mine?: PlanRow; friends: FriendPlanRow[] }>();
    for (const p of Object.values(plans)) {
      if (p.date < todayKey) continue;
      byDate.set(p.date, { date: p.date, mine: p, friends: [] });
    }
    if (sharing) {
      for (const fp of friendPlans) {
        if (fp.date < todayKey) continue;
        const existing = byDate.get(fp.date);
        if (existing) {
          existing.friends.push(fp);
        } else {
          byDate.set(fp.date, { date: fp.date, friends: [fp] });
        }
      }
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [plans, friendPlans, sharing, todayKey]);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white">Training Schedule</h1>
          <p className="text-gray-400 text-sm mt-1">Tap today or a future day to plan your training.</p>
        </div>
      </div>

      {hasConsent || membership ? (
        <section className="bg-[#0a0a0a] border border-white/10 rounded-xl p-4 mb-5 max-w-2xl">
          <div className="flex gap-3 items-center">
            {sharing ? <Eye className="h-5 w-5 text-red-400" /> : <EyeOff className="h-5 w-5 text-gray-400" />}
            <h2 className="text-white font-semibold text-sm">
              {sharing ? `Sharing at ${membership?.gymName}` : hasConsent ? "Previous sharing settings" : "Your schedule is private"}
            </h2>
          </div>
          <p className="text-gray-400 text-xs mt-2 leading-relaxed">
            {hasConsent && !sharing
              ? "You can turn off sharing from your previous membership here."
              : `Share your first name, last initial, planned time blocks and monthly and lifetime training totals with other members who opt in at ${membership?.gymName}. Notes and gym labels stay private.`}
          </p>
          <div className="flex gap-4 items-center mt-3">
            <button onClick={toggleVisibility} disabled={saving || refreshing} className="text-white text-xs font-semibold border border-white/20 rounded-lg px-3 py-2 disabled:opacity-50">
              {hasConsent ? "Turn off sharing" : "Share schedule and join leaderboard"}
            </button>
            {sharing && <Link href="/student/leaderboard" className="text-red-400 text-xs underline">Leaderboard</Link>}
          </div>
        </section>
      ) : (
        <p className="inline-flex items-center gap-2 text-gray-400 text-xs mb-5">
          <EyeOff className="w-4 h-4" /> Your schedule is private.
        </p>
      )}
      {error && <p role="alert" className="text-red-400 text-sm mb-3">{error}</p>}

      {/* Day detail editor. compact, pinned above the calendar */}
      {selectedDate && (
        <div className="bg-[#0a0a0a] border border-[#dc2626]/40 rounded-lg p-3 mb-4 max-w-2xl">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <p className="text-white text-sm font-bold truncate">
                {selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {selPlan && (
                <button onClick={() => selKey && deletePlanByDate(selKey)} disabled={saving} className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 text-[10px] uppercase tracking-wider">
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
              <button onClick={() => setSelectedDate(null)} className="text-gray-400 hover:text-white text-lg leading-none">×</button>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-2">
            <CompactBlock label="AM" icon={<Sunrise className="h-3 w-3" />} active={draftMorning} onClick={() => setDraftMorning(!draftMorning)} />
            <CompactBlock label="Noon" icon={<Sun className="h-3 w-3" />} active={draftNoon} onClick={() => setDraftNoon(!draftNoon)} />
            <CompactBlock label="PM" icon={<Sunset className="h-3 w-3" />} active={draftAfternoon} onClick={() => setDraftAfternoon(!draftAfternoon)} />
          </div>
          <input
            aria-label="Gym (optional)"
            type="text"
            maxLength={120}
            value={draftGym}
            onChange={(e) => setDraftGym(e.target.value)}
            placeholder="Gym (optional)"
            className="w-full mb-2 bg-black border border-white/10 rounded px-2 py-2 text-white text-sm"
          />

          <button
            onClick={saveDraft}
            disabled={saving}
            className="w-full bg-[#dc2626] hover:bg-[#b91c1c] text-white font-semibold py-1.5 rounded text-xs disabled:opacity-50"
          >
            {saving ? "Saving..." : selPlan ? "Update" : "Mark as training day"}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <div className="lg:col-span-2 bg-[#0a0a0a] border border-white/10 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <button aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="p-1.5 rounded hover:bg-white/5 text-gray-400 hover:text-white">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold text-white">{monthLabel}</h2>
            <button aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="p-1.5 rounded hover:bg-white/5 text-gray-400 hover:text-white">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 pb-4 border-b border-white/5 text-xs text-gray-400">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#dc2626]" /> You</span>
            {sharing && <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-400" /> Teammates</span>}
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {DAY_INITIALS.map((d, i) => (<div key={i} className="text-center text-xs text-gray-400 font-semibold py-1">{d}</div>))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const k = dateKey(d);
              const mine = plans[k];
              const fc = friendsByDate.get(k)?.length ?? 0;
              const isToday = isSameDay(d, today);
              const past = isPast(d);
              const isSel = !!selectedDate && isSameDay(d, selectedDate);
              return (
                <button
                  key={i}
                  onClick={() => !past && setSelectedDate(d)}
                  aria-label={d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                  aria-pressed={isSel}
                  disabled={past || saving}
                  className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm transition border ${
                    isSel ? "bg-[#dc2626]/20 border-[#dc2626] text-white"
                    : mine ? "bg-[#dc2626]/15 border-[#dc2626]/40 text-white"
                    : isToday ? "border-white/30 text-white"
                    : past ? "border-transparent text-gray-700 cursor-not-allowed"
                    : "border-white/5 text-gray-300 hover:bg-white/5"
                  }`}
                >
                  <span className={isToday ? "font-bold" : ""}>{d.getDate()}</span>
                  <div className="mt-0.5 flex items-center gap-0.5">
                    {mine && <span className="h-1.5 w-1.5 rounded-full bg-[#dc2626]" />}
                    {fc > 0 && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Side panel: one card per day, mine + friends combined */}
        <div className="space-y-3">
          <h2 className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Upcoming ({unifiedDays.length})</h2>
          {unifiedDays.length === 0 ? (
            <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-5">
              <p className="text-gray-400 text-sm">No training planned yet. Tap a day on the calendar to start.</p>
            </div>
          ) : (
            unifiedDays.slice(0, 12).map((day) => {
              const logged = sessions.filter((s) => s.date === day.date);
              const plannerId = logged.find((s) => s.plannerId)?.plannerId;
              return <DayCard
                key={day.date}
                date={day.date}
                mine={day.mine}
                friends={day.friends}
                isToday={day.date === todayKey}
                isCompleted={!!day.mine && logged.length > 0}
                saving={saving}
                onEdit={() => setSelectedDate(new Date(day.date + "T00:00:00"))}
                onDelete={day.mine ? () => deletePlanByDate(day.date) : undefined}
                onMarkComplete={day.date === todayKey && !logged.length ? () => markComplete(day.date) : undefined}
                onUnmarkComplete={plannerId ? () => unmarkComplete(plannerId) : undefined}
              />;
            })
          )}
        </div>
      </div>
    </div>
  );
}

function CompactBlock({ label, icon, active, onClick }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded border px-2 py-1.5 text-xs font-semibold transition ${
        active ? "bg-[#dc2626]/20 border-[#dc2626] text-white" : "bg-white/5 border-white/10 text-gray-400 hover:border-white/20"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function blockSummary(p: Omit<PlanRow, "gym">) {
  const blocks = [];
  if (p.morning) blocks.push("Morning");
  if (p.noon) blocks.push("Noon");
  if (p.afternoon) blocks.push("Afternoon");
  return blocks.join(" · ") || "Training";
}

function DayCard({
  date,
  mine,
  friends,
  isCompleted = false,
  isToday,
  saving,
  onEdit,
  onDelete,
  onMarkComplete,
  onUnmarkComplete,
}: {
  date: string;
  mine?: PlanRow;
  friends: FriendPlanRow[];
  isCompleted?: boolean;
  isToday: boolean;
  saving: boolean;
  onEdit: () => void;
  onDelete?: () => void;
  onMarkComplete?: () => void;
  onUnmarkComplete?: () => void;
}) {
  const [y, m, dd] = date.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, dd || 1);
  const hasMine = !!mine;

  return (
    <div
      className={`group bg-[#0a0a0a] border rounded-xl overflow-hidden transition ${
        isCompleted
          ? "border-green-500/50 hover:border-green-500/70"
          : hasMine
          ? "border-[#dc2626]/30 hover:border-[#dc2626]/60"
          : "border-blue-500/20 hover:border-blue-500/40"
      }`}
    >
      <div className="flex items-center gap-3 p-4">
        <button onClick={onEdit} disabled={saving} className="flex items-center gap-3 min-w-0 flex-1 text-left">
          <div className={`h-12 w-12 rounded-lg flex flex-col items-center justify-center shrink-0 ${
            hasMine ? "bg-[#dc2626]/20 text-[#ef4444]" : "bg-blue-400/20 text-blue-400"
          }`}>
            <span className="text-[10px] font-bold uppercase leading-none">{d.toLocaleDateString("en-US", { month: "short" })}</span>
            <span className="text-lg font-bold leading-none mt-0.5">{d.getDate()}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white font-semibold text-sm flex flex-wrap items-center gap-2">
              {isToday ? "Today" : d.toLocaleDateString("en-US", { weekday: "long" })}
              {isCompleted && (
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-green-400 font-bold">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  Completed
                </span>
              )}
            </p>
            {hasMine ? (
              <p className={`text-xs truncate ${isCompleted ? "text-gray-400 line-through" : "text-gray-400"}`}>
                {blockSummary(mine)}{mine.gym ? ` · ${mine.gym}` : ""}
              </p>
            ) : (
              <p className="text-blue-400/80 text-xs">Teammates only</p>
            )}
          </div>
        </button>

        {/* A manual session can show completion but cannot be undone here. */}
        {hasMine && (onMarkComplete || onUnmarkComplete) && (
          <button
            disabled={saving}
            onClick={(e) => {
              e.stopPropagation();
              if (isCompleted) {
                if (confirm("Remove the 60-minute session logged from this schedule?")) {
                  onUnmarkComplete?.();
                }
              } else {
                onMarkComplete?.();
              }
            }}
            className={`shrink-0 min-h-10 px-2 rounded-lg text-xs font-semibold transition border ${
              isCompleted
                ? "bg-green-500/10 border-green-500/50 text-green-300"
                : "bg-white/5 border-white/20 text-white hover:border-green-500/60 hover:text-green-400"
            }`}
            title={isCompleted ? "Undo planner session" : "Log a 60-minute class"}
          >
            {isCompleted ? "Undo" : "Log 60 min"}
          </button>
        )}

        {hasMine && onDelete && !isCompleted && (
          <button
            disabled={saving}
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Delete training on ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}?`)) {
                onDelete();
              }
            }}
            className="text-gray-400 hover:text-[#ef4444] transition p-1 shrink-0"
            title="Delete"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        )}
      </div>

      {friends.length > 0 && (
        <div className="border-t border-white/5 bg-white/[0.02] px-4 py-3">
          <p className="text-[10px] uppercase tracking-wider text-blue-400 font-semibold mb-2">
            {friends.length} teammate{friends.length === 1 ? "" : "s"} training
          </p>
          <div className="space-y-1.5">
            {friends.map((f, i) => (
              <div key={`${f.friendName}-${i}`} className="flex items-center gap-2 text-xs">
                <div className="h-5 w-5 rounded-full bg-blue-400/20 text-blue-400 flex items-center justify-center text-[9px] font-bold shrink-0">
                  {f.friendName.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                </div>
                <span className="text-white font-medium">{f.friendName}</span>
                <span className="text-gray-400 truncate">
                  {blockSummary(f)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

