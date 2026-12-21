import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, BookOpen, Building2, ChevronRight, Crosshair, Plus } from "lucide-react";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { studentMemberships } from "@/lib/student-membership";
import { upcomingOccurrences } from "@/lib/class-window";
import { trainingSessionTypeLabel } from "@/lib/training-session";
import { dayLabel } from "@/lib/student-calendar";
import WeeklyGoalRing from "@/components/student/WeeklyGoalRing";
import NextPlan from "./NextPlan";

export default async function TodayPage() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId) redirect("/sign-in");
  if (session.impersonatorId) return null;
  const { studentId } = session;
  const now = new Date();
  const [student, latest, dates, plans, memberships] = await Promise.all([
    prisma.student.findUnique({
      where: { id: studentId },
      select: { weeklyGoal: true, firstName: true, focusMove: true, focusCue: true },
    }),
    prisma.trainingSession.findFirst({
      where: { studentId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { sessionType: true, date: true, duration: true, focusMove: true, focusReps: true },
    }),
    prisma.trainingSession.findMany({
      where: { studentId, date: { gte: new Date(now.getTime() - 9 * 86400000) } },
      select: { date: true },
    }),
    prisma.studentTrainingPlan.findMany({
      where: { studentId, date: { gte: new Date(now.getTime() - 2 * 86400000) } },
      select: { date: true, morning: true, noon: true, afternoon: true }, orderBy: { date: "asc" },
    }),
    studentMemberships(studentId),
  ]);
  if (!student) redirect("/sign-in");

  const gym = (memberships.find(m => m.gymId === session.gymId) ?? memberships[0])?.gym;
  const slots = gym ? await prisma.classSchedule.findMany({ where: { gymId: gym.id, active: true } }) : [];
  const upcoming = gym && upcomingOccurrences(slots, now, gym.timezone || "America/Chicago", 7)[0];
  const { focusMove, focusCue } = student;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-5 text-3xl font-bold tracking-tight text-white">Today</h1>
      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr] lg:gap-5">
        <section className="relative isolate overflow-hidden rounded-3xl border border-red-300/15 bg-linear-to-br from-[#351a20] via-[#23191d] to-[#19191b] p-6 lg:p-7">
          <div aria-hidden className="absolute -top-12 -right-14 -z-10 size-48 rounded-full border-[22px] border-red-400/5 ring-[22px] ring-red-400/5" />
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-red-300 uppercase">
            <Crosshair size={18} aria-hidden /> {focusMove ? "Today’s focus" : "My training"}
          </p>
          <h2 className="mt-6 text-[1.8rem] leading-tight font-bold tracking-tight break-words text-white">
            {focusMove || (latest ? "What’s next?" : "Welcome, " + student.firstName + ".")}
          </h2>
          <p className="mt-2 text-base leading-relaxed break-words text-zinc-300">
            {focusMove ? focusCue || "Count your reps when you log your session." :
              latest ? "Pick one move to work on next class." : "Log your last class or choose one move to work on next time."}
          </p>
          <Link href="/student/training" className="mt-7 flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#cf2329] px-4 font-semibold text-white hover:bg-red-700">
            <Plus size={20} aria-hidden /> {latest ? "Log a session" : "Log my last class"}
          </Link>
          <Link href="/student/practice" className="mt-2 -mb-2 flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold hover:underline">
            {focusMove ? "Change focus" : "Pick my next focus"} <ArrowUpRight size={16} aria-hidden />
          </Link>
        </section>
        <div className="grid gap-4">
          <WeeklyGoalRing dates={dates.map(d => d.date.toISOString().slice(0, 10))} goal={student.weeklyGoal} />
          {latest && <Link href="/student/training#history" className="block rounded-2xl border border-white/10 bg-[#191a1d] p-5 hover:border-white/20">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-zinc-400 uppercase">
              <BookOpen size={16} aria-hidden /> Last session <ChevronRight size={17} className="ml-auto" aria-hidden />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-white">{trainingSessionTypeLabel(latest.sessionType)} · {latest.duration} min</span>
              <time className="text-sm text-zinc-400">{dayLabel(latest.date.toISOString().slice(0, 10))}</time>
            </div>
            {latest.focusMove && latest.focusReps !== null && <p className="mt-2 text-sm break-words text-emerald-300">{latest.focusMove} · {latest.focusReps} {latest.focusReps === 1 ? "rep" : "reps"}</p>}
          </Link>}
          <NextPlan plans={plans.map(({ date, ...plan }) => ({ ...plan, day: date.toISOString().slice(0, 10) }))} />
          {gym && <Link href={"/student/academy?gym=" + encodeURIComponent(gym.id)} className="flex items-center gap-4 rounded-2xl border border-white/10 p-5 hover:border-white/20">
            <Building2 size={22} aria-hidden className="shrink-0 text-zinc-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words text-white">{gym.name}</p>
              <p className="mt-1 text-sm text-zinc-400" data-academy-next>
                {upcoming ? dayLabel(upcoming.dateKey) + " · " + upcoming.startTime + " · " + trainingSessionTypeLabel(upcoming.classType) : "Academy schedule"}
              </p>
            </div>
            <ChevronRight size={18} className="text-zinc-400" aria-hidden />
          </Link>}
        </div>
      </div>
    </div>
  );
}
