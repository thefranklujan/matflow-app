"use client";

import { useState, useEffect, useCallback, useMemo } from "react";

import { CLASS_TYPES } from "@/lib/constants";

// TODO: Locations will come from the Gym model
const LOCATIONS: { value: string; label: string }[] = [];

interface MemberItem {
  id: string;
  firstName: string;
  lastName: string;
  beltRank: string;
  approved: boolean;
  active: boolean;
}

/**
 * Owner roll call. `initialDate` is today in the academy's timezone (computed
 * on the server), so an evening class never defaults to tomorrow.
 */
export default function AdminAttendanceClient({ initialDate }: { initialDate: string }) {
  const [classDate, setClassDate] = useState(initialDate);
  const [classType, setClassType] = useState<string>(CLASS_TYPES[0].value);
  // Default to "main" so attendance saves work even before per-gym locations exist.
  const [locationSlug, setLocationSlug] = useState<string>(LOCATIONS[0]?.value ?? "main");
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [checkedIn, setCheckedIn] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadAttendance = useCallback(async () => {
    const res = await fetch(`/api/admin/attendance?classDate=${classDate}&classType=${encodeURIComponent(classType)}`);
    if (res.ok) {
      const records: { memberId: string }[] = await res.json();
      setCheckedIn(new Set(records.map((r) => r.memberId)));
    }
  }, [classDate, classType]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const membersRes = await fetch("/api/admin/members");
    if (membersRes.ok) {
      const allMembers: MemberItem[] = await membersRes.json();
      setMembers(
        allMembers
          .filter((m) => m.approved && m.active)
          .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)),
      );
    }
    await loadAttendance();
    setSelected(new Set());
    setLoading(false);
  }, [loadAttendance]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Changing location starts a fresh selection.
  useEffect(() => {
    setSelected(new Set());
  }, [locationSlug]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? members.filter((m) => `${m.firstName} ${m.lastName}`.toLowerCase().includes(q)) : members;
  }, [members, query]);

  function toggleMember(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll() {
    setSelected(new Set(shown.filter((m) => !checkedIn.has(m.id)).map((m) => m.id)));
  }

  async function handleSubmit() {
    if (selected.size === 0 || submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classDate, classType, locationSlug, memberIds: Array.from(selected) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // Saving twice never double counts: the server skips anyone already in.
        await loadAttendance();
        setSelected(new Set());
        setMessage({ kind: "ok", text: `Saved. ${data.count} checked in.` });
      } else {
        setMessage({ kind: "error", text: `${data.error || "Not saved."} Your selection is kept; try again.` });
      }
    } catch {
      setMessage({ kind: "error", text: "Not saved: no connection. Your selection is kept; try again." });
    }
    setSubmitting(false);
  }

  async function undo(member: MemberItem) {
    setRemoving(member.id);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classDate, classType, memberId: member.id }),
      });
      if (res.ok) {
        await loadAttendance();
        setMessage({ kind: "ok", text: `Removed ${member.firstName} from this class.` });
      } else {
        setMessage({ kind: "error", text: `Could not remove ${member.firstName}. Try again.` });
      }
    } catch {
      setMessage({ kind: "error", text: "No connection. Try again." });
    }
    setRemoving(null);
  }

  const field =
    "w-full bg-brand-gray border border-brand-gray rounded-lg px-3 py-3 text-white text-base focus:outline-none focus:border-brand-accent";

  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-4">Record Attendance</h1>

      <div className="bg-brand-dark border border-brand-gray rounded-lg p-4 mb-4">
        <div className={`grid grid-cols-2 ${LOCATIONS.length ? "md:grid-cols-3" : ""} gap-3`}>
          <label className="block">
            <span className="block text-sm text-gray-400 mb-1">Date</span>
            <input aria-label="Attendance date" type="date" value={classDate} onChange={(e) => setClassDate(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="block text-sm text-gray-400 mb-1">Class</span>
            <select aria-label="Class type" value={classType} onChange={(e) => setClassType(e.target.value)} className={field}>
              {CLASS_TYPES.map((ct) => (
                <option key={ct.value} value={ct.value}>{ct.label}</option>
              ))}
            </select>
          </label>
          {LOCATIONS.length > 0 && (
            <label className="block">
              <span className="block text-sm text-gray-400 mb-1">Location</span>
              <select aria-label="Location" value={locationSlug} onChange={(e) => setLocationSlug(e.target.value)} className={field}>
                {LOCATIONS.map((loc) => (
                  <option key={loc.value} value={loc.value}>{loc.label}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {classDate !== initialDate && (
          <p className="mt-2 text-xs text-yellow-400">Not today. You are recording for {classDate}.</p>
        )}
      </div>

      <div className="bg-brand-dark border border-brand-gray rounded-lg p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="text-white font-semibold" aria-live="polite">
            <span className="text-2xl text-brand-accent">{checkedIn.size}</span>{" "}
            <span className="text-sm text-gray-400">checked in · {members.length} on roster</span>
          </p>
          <div className="flex items-center gap-1">
            <button onClick={selectAll} className="text-sm text-brand-accent px-2 py-2">Select all</button>
            <button onClick={() => setSelected(new Set())} className="text-sm text-gray-400 px-2 py-2">Clear</button>
          </div>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a student"
          aria-label="Find a student"
          className={`${field} mb-3`}
        />

        {loading ? (
          <p className="text-gray-400 text-sm">Loading…</p>
        ) : members.length === 0 ? (
          <p className="text-gray-400 text-sm">No one on your roster yet. Add students on the Roster page.</p>
        ) : (
          <ul className="space-y-1.5" aria-label="Roll call">
            {shown.map((member) => {
              const already = checkedIn.has(member.id);
              const isSelected = selected.has(member.id);
              return (
                <li key={member.id}>
                  {already ? (
                    <div className="flex items-center gap-3 px-3 py-3 rounded-lg bg-green-500/10 border border-green-500/30">
                      <span aria-hidden className="w-6 h-6 rounded-md bg-green-500 text-brand-black grid place-items-center text-sm font-bold">✓</span>
                      <span className="text-white text-base flex-1 min-w-0 truncate">{member.firstName} {member.lastName}</span>
                      <span className="text-xs text-green-400">In</span>
                      <button
                        type="button"
                        onClick={() => undo(member)}
                        disabled={removing === member.id}
                        className="text-sm text-gray-300 border border-brand-gray rounded-lg px-3 py-1.5 hover:border-red-400 hover:text-red-400 disabled:opacity-50"
                        aria-label={`Undo check-in for ${member.firstName} ${member.lastName}`}
                      >
                        {removing === member.id ? "…" : "Undo"}
                      </button>
                    </div>
                  ) : (
                    <label
                      className={`flex items-center gap-3 px-3 py-3 rounded-lg cursor-pointer transition ${
                        isSelected ? "bg-brand-accent/10 border border-brand-accent/40" : "border border-transparent hover:bg-brand-gray/30"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleMember(member.id)}
                        className="w-6 h-6 rounded border-brand-gray bg-brand-gray text-brand-accent focus:ring-brand-accent"
                      />
                      <span className="text-white text-base flex-1 min-w-0 truncate">{member.firstName} {member.lastName}</span>
                      <span className="text-gray-400 text-xs capitalize">{member.beltRank}</span>
                    </label>
                  )}
                </li>
              );
            })}
            {shown.length === 0 && <li className="text-gray-400 text-sm px-3 py-2">No one matches “{query}”.</li>}
          </ul>
        )}

        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={`mt-4 text-sm ${message.kind === "ok" ? "text-green-400" : "text-red-400"}`}>
            {message.text}
          </p>
        )}

        {/* On a phone the save button stays in reach above the tab bar while the list scrolls. */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 px-4 py-3 bg-brand-dark/95 border-t border-brand-gray md:static md:mx-0 md:px-0 md:pb-0 md:bg-transparent">
          <button
            onClick={handleSubmit}
            disabled={submitting || selected.size === 0}
            className="w-full md:w-auto bg-brand-accent text-brand-black font-bold px-5 py-3 rounded-lg hover:bg-brand-accent/90 transition text-base disabled:opacity-50"
          >
            {submitting ? "Saving…" : `Record Attendance (${selected.size} selected)`}
          </button>
        </div>
      </div>
    </div>
  );
}
