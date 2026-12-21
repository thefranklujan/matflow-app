export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { studentSharing } from "@/lib/student-sharing";
import TrainingPlanClient from "./TrainingPlanClient";

export default async function StudentSchedulePage() {
  const sharing = await studentSharing();
  if (!sharing) redirect("/sign-in");
  const { studentId, membership, participants, enabled, hasConsent } = sharing;
  const peers = new Map(participants.filter((s) => s.id !== studentId).map((s) => [s.id, s.name]));

  // Include yesterday in UTC so a student's local evening is still available.
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - 1);
  const horizon = new Date(start);
  horizon.setUTCDate(start.getUTCDate() + 62);
  const slots = { date: true, morning: true, noon: true, afternoon: true } as const;
  const [myPlans, friendPlans, sessions] = await Promise.all([
    prisma.studentTrainingPlan.findMany({
      where: { studentId, date: { gte: start } },
      select: { ...slots, gym: true },
      orderBy: { date: "asc" },
    }),
    peers.size ? prisma.studentTrainingPlan.findMany({
      where: { studentId: { in: [...peers.keys()] }, date: { gte: start, lte: horizon } },
      select: { ...slots, studentId: true },
      orderBy: { date: "asc" },
      take: 100,
    }) : [],
    prisma.trainingSession.findMany({
      where: { studentId, date: { gte: start } },
      select: { id: true, date: true, source: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <TrainingPlanClient
      initialDay={new Date().toISOString().slice(0, 10)}
      membership={membership}
      sharing={enabled}
      hasConsent={hasConsent}
      initialSessions={sessions.map(({ date, id, source }) => ({
        date: date.toISOString().slice(0, 10),
        plannerId: source === "planner" ? id : null,
      }))}
      initialPlans={myPlans.map((p) => ({ ...p, date: p.date.toISOString().slice(0, 10) }))}
      friendPlans={friendPlans.map(({ studentId, date, ...slots }) => ({
        ...slots,
        date: date.toISOString().slice(0, 10),
        friendName: peers.get(studentId)!,
      }))}
    />
  );
}
