export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { sendJoinRequestSubmittedToAdmin } from "@/lib/email";
import { logActivity } from "@/lib/activity-log";
import { notify } from "@/lib/push";
import { findGymOwner } from "@/lib/gym-owner";

export async function GET() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const requests = await prisma.joinRequest.findMany({
    where: { studentId: session.studentId },
    include: { gym: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ requests });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { gymId, message } = await req.json();
  if (!gymId) return NextResponse.json({ error: "Gym required" }, { status: 400 });

  // Prevent duplicates
  const existing = await prisma.joinRequest.findUnique({
    where: { studentId_gymId: { studentId: session.studentId, gymId } },
  });
  if (existing) return NextResponse.json({ error: "You already have a request for this gym" }, { status: 400 });

  // Prevent if already a member
  const existingMember = await prisma.member.findFirst({
    where: { studentId: session.studentId, gymId },
  });
  if (existingMember) return NextResponse.json({ error: "You are already a member" }, { status: 400 });

  const request = await prisma.joinRequest.create({
    data: { studentId: session.studentId, gymId, message: message || null },
    include: {
      gym: { select: { name: true, slug: true } },
      student: { select: { firstName: true, lastName: true } },
    },
  });

  // Email the gym owner (registration marker, not the oldest row: the oldest
  // row can be a student, who would then see the requester's name).
  const owner = await findGymOwner(gymId);
  if (owner?.email) {
    sendJoinRequestSubmittedToAdmin(
      owner.email,
      `${request.student.firstName} ${request.student.lastName}`,
      request.gym.name
    );
    // Push + persist inbox row for the gym owner on whatever device(s) they have tagged
    notify({
      externalIds: [owner.clerkUserId, owner.studentId ? `student-${owner.studentId}` : ""].filter(Boolean),
      kind: "join_request",
      title: "New join request",
      body: `${request.student.firstName} ${request.student.lastName} wants to join ${request.gym.name}`,
      url: "/app/requests",
      gymId,
    });
  }

  logActivity({ gymId, action: "join_request", actorId: session.studentId, actorName: `${request.student.firstName} ${request.student.lastName}`, targetName: request.gym.name });

  return NextResponse.json({ success: true, request }, { status: 201 });
}
