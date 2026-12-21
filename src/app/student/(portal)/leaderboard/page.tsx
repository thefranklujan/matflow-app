export const dynamic = "force-dynamic";

import Link from "next/link";
import { studentSharing } from "@/lib/student-sharing";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Trophy } from "lucide-react";

export default async function StudentLeaderboardPage() {
  const sharing = await studentSharing();
  if (!sharing) redirect("/sign-in");
  const { membership, enabled, studentId, participants } = sharing;
  if (!membership || !enabled) {
    return (
      <div className="max-w-lg">
        <h1 className="text-3xl font-bold text-white mb-3">Leaderboard</h1>
        <p className="text-gray-400 text-sm mb-4">
          {membership
            ? "Only members who choose to share at " + membership.gymName + " appear here."
            : "Leaderboards are available to active, approved members who choose to share at the same academy."}
        </p>
        <Link href="/student/schedule" className="text-sm text-red-400 underline">
          {membership || sharing.hasConsent ? "Manage sharing in your schedule" : "Plan your next session"}
        </Link>
      </div>
    );
  }

  const poolIds = participants.map((s) => s.id);
  const poolMap = new Map(participants.map((s) => [s.id, s.name]));
  const startOfMonth = new Date();
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);

  const [monthAgg, allTimeAgg] = await Promise.all([
    prisma.trainingSession.groupBy({
      by: ["studentId"],
      where: { studentId: { in: poolIds }, date: { gte: startOfMonth } },
      _count: { _all: true },
      _sum: { duration: true },
    }),
    prisma.trainingSession.groupBy({
      by: ["studentId"],
      where: { studentId: { in: poolIds } },
      _count: { _all: true },
      _sum: { duration: true },
    }),
  ]);

  function topTwenty(rows: typeof monthAgg) {
    return rows.map((r) => ({
      id: r.studentId,
      name: poolMap.get(r.studentId)!,
      sessions: r._count._all,
      hours: Math.round((r._sum.duration || 0) / 60),
    })).sort((a, b) => b.sessions - a.sessions).slice(0, 20);
  }

  const monthRows = topTwenty(monthAgg);
  const allTimeRows = topTwenty(allTimeAgg);
  const myMonthRank = monthRows.findIndex((r) => r.id === studentId) + 1;

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-2">
            <Trophy className="h-7 w-7 text-[#ef4444]" /> Leaderboard
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Members sharing at {membership.gymName}
          </p>
        </div>
        {myMonthRank > 0 && (
          <div className="bg-[#0a0a0a] border border-[#dc2626]/30 rounded-xl px-4 py-3 text-center">
            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Your Rank</p>
            <p className="text-2xl font-bold text-[#ef4444]">#{myMonthRank}</p>
          </div>
        )}
      </div>

      <LeaderboardTable title="This Month" rows={monthRows} highlightId={studentId} />
      <div className="mt-8" />
      <LeaderboardTable title="All Time" rows={allTimeRows} highlightId={studentId} />
    </div>
  );
}

function LeaderboardTable({
  title,
  rows,
  highlightId,
}: {
  title: string;
  rows: Array<{ id: string; name: string; sessions: number; hours: number }>;
  highlightId: string;
}) {
  if (rows.length === 0) {
    return (
      <div>
        <h2 className="text-xs uppercase tracking-wider text-gray-400 font-semibold mb-3">{title}</h2>
        <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-5">
          <p className="text-gray-400 text-sm">No sessions logged yet.</p>
        </div>
      </div>
    );
  }
  return (
    <div>
      <h2 className="text-xs uppercase tracking-wider text-gray-400 font-semibold mb-3">{title}</h2>
      <div className="bg-[#0a0a0a] border border-white/10 rounded-xl overflow-hidden">
        {rows.map((r, i) => {
          const rank = i + 1;
          const isMe = r.id === highlightId;
          const medal = rank === 1 ? "#fbbf24" : rank === 2 ? "#d4d4d4" : rank === 3 ? "#b45309" : null;
          return (
            <div
              key={r.id}
              className={`flex items-center gap-3 px-4 py-3 border-b border-white/5 last:border-b-0 ${
                isMe ? "bg-[#dc2626]/8" : ""
              }`}
            >
              <div
                className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0`}
                style={
                  medal
                    ? { background: medal, color: "#000" }
                    : undefined
                }
              >
                {!medal && <span className="text-gray-400">{rank}</span>}
                {medal && rank}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white font-semibold text-sm truncate">
                  {r.name} {isMe && <span className="text-[#ef4444] text-[10px] font-normal">(you)</span>}
                </p>
                <span className="text-gray-400 text-xs">{r.hours}h</span>
              </div>
              <div className="text-right">
                <p className="text-white text-xl font-bold leading-none">{r.sessions}</p>
                <p className="text-gray-400 text-[10px] uppercase tracking-wider">sessions</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
