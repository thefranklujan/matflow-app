export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { VALID_MEMBERSHIP } from "@/lib/student-membership";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (typeof body?.sharing !== "boolean") {
    return NextResponse.json({ error: "Choose whether to share." }, { status: 400 });
  }

  const { studentId, memberId, gymId } = session;
  const sharing: boolean = body.sharing;
  // A changed login or a stale tab must never opt in to a different academy.
  if (sharing && (!memberId || !gymId || body.memberId !== memberId)) {
    return NextResponse.json({ error: "Membership changed. Reload and try again." }, { status: 403 });
  }
  const result = await prisma.student.updateMany({
    where: {
      id: studentId,
      // Re-check the signed-in membership as part of the write. Opt-out is unconditional.
      ...(sharing ? { memberships: { some: { id: memberId, gymId, ...VALID_MEMBERSHIP } } } : {}),
    },
    data: {
      shareSchedule: sharing,
      showFriendsSchedule: sharing,
      sharingOptInAt: sharing ? new Date() : null,
      sharingMemberId: sharing ? memberId : null,
    },
  });
  if (!result.count) {
    return NextResponse.json({ error: "You need an approved, active membership." }, { status: 403 });
  }
  return NextResponse.json({ success: true });
}
