import { NextRequest, NextResponse } from "next/server";
import { requireOwnerAccess, entitlementErrorBody } from "@/lib/owner-access";
import { prisma } from "@/lib/prisma";
import { MEMBER_SAFE_SELECT } from "@/lib/member-select";
import { addParticipant, RosterError } from "@/lib/roster-participant";
import { MemberLimitError } from "@/lib/member-capacity";
import { logActivity } from "@/lib/activity-log";

export async function GET() {
  try {
    const { gymId } = await requireOwnerAccess();

    const members = await prisma.member.findMany({
      where: { gymId },
      select: MEMBER_SAFE_SELECT,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(members);
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

/** Owner adds a participant by name (email optional). Takes one roster place. */
export async function POST(req: NextRequest) {
  let gymId: string;
  try {
    ({ gymId } = await requireOwnerAccess());
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const member = await addParticipant({
      gymId,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      beltRank: body.beltRank,
    });
    logActivity({ gymId, action: "member_added", targetId: member.id, targetName: `${member.firstName} ${member.lastName}`.trim() });
    return NextResponse.json(member, { status: 201 });
  } catch (err) {
    if (err instanceof RosterError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    if (err instanceof MemberLimitError) {
      return NextResponse.json(
        { error: `Your roster is full (${err.current}/${err.limit}). Archive someone who left or upgrade your plan.`, code: "ROSTER_FULL" },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: "Could not add this person. Try again." }, { status: 500 });
  }
}
