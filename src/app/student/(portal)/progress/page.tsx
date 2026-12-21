import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import WeeklyGoalRing from "@/components/student/WeeklyGoalRing";
import TrainingHeatmap from "@/components/student/TrainingHeatmap";

export default async function ProgressPage() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId) redirect("/sign-in");
  if (session.impersonatorId) return null;
  const where = { studentId: session.studentId };
  const [student, totals, sessions] = await Promise.all([
    prisma.student.findUnique({
      where: { id: session.studentId }, select: { beltRank: true, stripes: true, weeklyGoal: true },
    }),
    prisma.trainingSession.aggregate({ where, _sum: { duration: true, rollsWon: true, rollsLost: true } }),
    prisma.trainingSession.findMany({ where, select: { date: true } }),
  ]);
  if (!student) redirect("/sign-in");
  const { duration, rollsWon, rollsLost } = totals._sum;
  const wins = rollsWon ?? 0;
  const rolls = wins + (rollsLost ?? 0);
  const dates = sessions.map(s => s.date.toISOString().slice(0, 10));
  const stats = [
    { label: "Sessions", value: sessions.length },
    { label: "Mat hours", value: Number(((duration ?? 0) / 60).toFixed(1)) },
    { label: "Win rate", value: rolls ? Math.round(100 * wins / rolls) + "%" : "–" },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-3xl font-bold tracking-tight text-white">Progress</h1>
      {!sessions.length && <div className="mb-4 rounded-2xl border border-white/10 p-5">
        <h2 className="text-xl font-semibold tracking-tight text-white">Start your training history</h2>
        <p className="mt-1 text-sm text-zinc-300">Your time on the mat and training streaks will show up here.</p>
        <Link className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#cf2329] px-5 font-semibold text-white" href="/student/training">Log my last class</Link>
      </div>}
      <dl className="mb-4 grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-[#191a1d] py-5 text-center">
        {stats.map(({ label, value }) => <div key={label} className="flex flex-col-reverse gap-1">
          <dt className="text-sm text-zinc-400">{label}</dt>
          <dd className="text-2xl font-bold tracking-tight text-white tabular-nums md:text-3xl">{value}</dd>
        </div>)}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <WeeklyGoalRing dates={dates} goal={student.weeklyGoal} />
        <Link href="/student/profile" className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#191a1d] p-5 hover:border-white/20">
          <div>
            <p className="text-sm text-zinc-400">Personal rank</p>
            <p className="mt-1 font-semibold text-white"><span className="capitalize">{student.beltRank}</span> belt · {student.stripes} {student.stripes === 1 ? "stripe" : "stripes"}</p>
          </div>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-zinc-400" />
        </Link>
      </div>
      <TrainingHeatmap dates={dates} />
      <Link href="/student/training#history" className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-semibold hover:bg-white/5">
        View training history <ChevronRight size={16} aria-hidden />
      </Link>
    </div>
  );
}
