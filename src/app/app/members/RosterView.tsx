"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import MemberActions from "./MemberActions";
import ClaimLinkButton from "./ClaimLinkButton";
import MiniBelt from "@/components/members/MiniBelt";

export interface RosterRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  beltRank: string;
  beltLabel: string;
  stripes: number;
  approved: boolean;
  active: boolean;
  isAmbassador: boolean;
  isOwner: boolean;
  hasApp: boolean;
}

function StatusChips({ m }: { m: RosterRow }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {!m.approved && <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400">Pending</span>}
      {!m.active && <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">Inactive</span>}
      {m.approved && m.active && (
        <span className={`text-xs px-2 py-0.5 rounded-full ${m.hasApp ? "bg-green-500/20 text-green-400" : "bg-brand-gray text-gray-300"}`}>
          {m.hasApp ? "App linked" : "No app yet"}
        </span>
      )}
    </span>
  );
}

export default function RosterView({ rows }: { rows: RosterRow[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((m) =>
      `${m.firstName} ${m.lastName} ${m.email ?? ""}`.toLowerCase().includes(needle),
    );
  }, [q, rows]);

  const canLink = (m: RosterRow) => !m.hasApp && !m.isOwner && m.active && m.approved;

  return (
    <div className="space-y-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or email"
        aria-label="Search roster"
        className="w-full bg-brand-dark border border-brand-gray rounded-lg px-4 py-3 text-white text-base focus:outline-none focus:border-brand-accent"
      />

      {/* One card per person at every width, every action within reach. */}
      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-2" aria-label="Roster">
        {shown.map((m) => (
          <li key={m.id} className="bg-brand-dark border border-brand-gray rounded-lg p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/app/members/${m.id}`} className="block text-white font-medium truncate">
                  {m.firstName} {m.lastName}
                  {m.isAmbassador && <span title="Gym Ambassador" className="ml-1 text-yellow-400">👑</span>}
                </Link>
                <p className="text-sm text-gray-400 truncate">{m.email ?? "No email"}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm text-gray-300">{m.beltLabel}</p>
                <MiniBelt beltRank={m.beltRank} stripes={m.stripes} />
              </div>
            </div>
            <div className="mt-2"><StatusChips m={m} /></div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-gray/50 pt-3">
              {canLink(m) && <ClaimLinkButton memberId={m.id} firstName={m.firstName} />}
              <MemberActions
                memberId={m.id}
                memberName={`${m.firstName} ${m.lastName}`}
                approved={m.approved}
                active={m.active}
                isOwner={m.isOwner}
              />
            </div>
          </li>
        ))}
      </ul>

      {rows.length === 0 && (
        <div className="text-center py-8 text-gray-400">No one on your roster yet. Add your first student above.</div>
      )}
      {rows.length > 0 && shown.length === 0 && (
        <div className="text-center py-8 text-gray-400">No one matches “{q}”.</div>
      )}
    </div>
  );
}
