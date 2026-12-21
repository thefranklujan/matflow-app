export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { parseDateKey } from "@/lib/training-session";

export async function GET() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // A home gym is a personal label. Reading a profile must never join a group,
  // infer a gym from nominations or write back to the student's record.
  const student = await prisma.student.findUnique({
    where: { id: session.studentId },
    select: {
      firstName: true, lastName: true, email: true, phone: true, homeGym: true,
      beltRank: true, stripes: true, trainingSince: true, avatarUrl: true, weeklyGoal: true,
    },
  });
  if (!student) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  return NextResponse.json({
    profile: { ...student, trainingSince: student.trainingSince?.toISOString().slice(0, 10) ?? null },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const { firstName, lastName, phone, homeGym, beltRank, stripes, trainingSince, weeklyGoal } = body ?? {};
  const since = typeof trainingSince === "string" ? parseDateKey(trainingSince) : null;
  if (
    !body || typeof body !== "object" || Array.isArray(body) ||
    [firstName, lastName].some((s) => s !== undefined && (typeof s !== "string" || !s.trim())) ||
    (phone != null && typeof phone !== "string") ||
    (homeGym != null && (typeof homeGym !== "string" || homeGym.length > 120)) ||
    (beltRank !== undefined && typeof beltRank !== "string") ||
    (stripes !== undefined && (!Number.isInteger(stripes) || stripes < 0 || stripes > 4)) ||
    (trainingSince != null && !since) ||
    (weeklyGoal !== undefined && !Number.isFinite(weeklyGoal))
  ) {
    return NextResponse.json({ error: "Check your profile details." }, { status: 400 });
  }
  const goal = weeklyGoal === undefined ? undefined : Math.max(1, Math.min(7, Math.round(weeklyGoal)));
  // Only update submitted fields. Membership and sharing have separate, verified writes.
  await prisma.student.update({
    where: { id: session.studentId },
    data: {
      firstName: firstName?.trim(),
      lastName: lastName?.trim(),
      phone: phone === undefined ? undefined : phone?.trim() || null,
      homeGym: homeGym === undefined ? undefined : homeGym?.trim() || null,
      beltRank,
      stripes,
      trainingSince: trainingSince === undefined ? undefined : since,
      weeklyGoal: goal,
    },
  });
  return NextResponse.json({ success: true, weeklyGoal: goal });
}
