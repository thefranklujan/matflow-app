"use server";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { currentTrainingStudent } from "@/lib/training-student";
import { TRAINING_TYPES, parseDateKey } from "@/lib/training-session";

const PAGE_SIZE = 20;

// Keep private journal searches out of URLs, browser history and referrers.
// The server resolves the owner again on every search or page change.
export async function trainingHistory(query = "", page = 0) {
  const student = await currentTrainingStudent();
  if (!student) return null;

  const term = typeof query === "string" ? query.trim().slice(0, 100) : "";
  const index = Number.isSafeInteger(page) && page >= 0 && page < 100_000_000 ? page : 0;
  const where: Prisma.TrainingSessionWhereInput = { studentId: student.id };
  if (term) {
    const match = { contains: term.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
    const types = TRAINING_TYPES.filter((type) => type.label.toLowerCase().includes(term.toLowerCase()));
    where.OR = [
      { techniques: match }, { partners: match }, { notes: match }, { focusMove: match },
      { sessionType: match }, { sessionType: { in: types.map((type) => type.value) } },
    ];
    const day = parseDateKey(term);
    if (day) where.OR.push({ date: { gte: day, lt: new Date(day.getTime() + 86400000) } });
  }

  const rows = await prisma.trainingSession.findMany({
    where,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    skip: index * PAGE_SIZE,
    take: PAGE_SIZE + 1,
    select: {
      id: true, date: true, duration: true, sessionType: true,
      techniques: true, partners: true, notes: true, rollsWon: true, rollsLost: true,
      focusMove: true, focusReps: true,
    },
  });
  return {
    query: term,
    page: index,
    hasMore: rows.length > PAGE_SIZE,
    entries: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, date: row.date.toISOString().slice(0, 10) })),
    focusMove: student.focusMove,
    focusCue: student.focusCue,
  };
}
