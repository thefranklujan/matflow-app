export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { parseDateKey } from "@/lib/training-session";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { studentId } = session;
  const body = await req.json().catch(() => null);
  const { date, morning, noon, afternoon, gym } = body ?? {};
  const day = typeof date === "string" ? parseDateKey(date) : null;
  if (!day || ![morning, noon, afternoon].every((v) => typeof v === "boolean")
    || (gym != null && (typeof gym !== "string" || gym.length > 120))) {
    return NextResponse.json({ error: "Check your date and time blocks." }, { status: 400 });
  }

  const data = { morning, noon, afternoon, gym: gym?.trim() || null };
  if (!morning && !noon && !afternoon) {
    await prisma.studentTrainingPlan.deleteMany({ where: { studentId, date: day } });
    return NextResponse.json({ deleted: true });
  }
  const plan = await prisma.studentTrainingPlan.upsert({
    where: { studentId_date: { studentId, date: day } },
    create: { studentId, date: day, ...data },
    update: data,
  });
  return NextResponse.json({ plan });
}

export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const day = parseDateKey(req.nextUrl.searchParams.get("date") ?? "");
  if (!day) return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  await prisma.studentTrainingPlan.deleteMany({ where: { studentId: session.studentId, date: day } });
  return NextResponse.json({ success: true });
}
