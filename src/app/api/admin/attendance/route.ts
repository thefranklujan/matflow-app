import { NextRequest, NextResponse } from "next/server";
import { requireOwnerAccess, entitlementErrorBody } from "@/lib/owner-access";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { notifyStreakMilestonesForMembers } from "@/lib/attendance-streak";
import { MEMBER_SAFE_SELECT } from "@/lib/member-select";

/** The stored instant for an academy-local class day: that date at 00:00 UTC. */
function classDayStart(raw: unknown): Date | null {
  // "YYYY-MM-DD", or an ISO timestamp whose date part is used (older callers).
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(raw)) return null;
  const key = raw.slice(0, 10);
  const d = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== key ? null : d;
}

export async function GET(req: NextRequest) {
  try {
    const { gymId } = await requireOwnerAccess();

    const { searchParams } = new URL(req.url);
    const classDate = searchParams.get("classDate");
    const classType = searchParams.get("classType");

    if (!classDate || !classType) {
      return NextResponse.json({ error: "classDate and classType required" }, { status: 400 });
    }

    // classDate is the academy-local calendar day (YYYY-MM-DD). Attendance
    // stores that day at 00:00 UTC (same as student check-in), so match the
    // UTC day exactly; never the server's own timezone.
    const day = classDayStart(classDate);
    if (!day) return NextResponse.json({ error: "classDate must be a date (YYYY-MM-DD)" }, { status: 400 });

    const records = await prisma.attendance.findMany({
      where: {
        gymId,
        classType,
        classDate: { gte: day, lt: new Date(day.getTime() + 24 * 60 * 60 * 1000) },
      },
      include: { member: { select: MEMBER_SAFE_SELECT } },
    });

    return NextResponse.json(records);
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { gymId } = await requireOwnerAccess();

    const body = await req.json();
    const { classDate, classType, memberIds } = body;
    // locationSlug is optional; default to "main" (mirrors the schedule route)
    // so attendance saves even before per-gym locations are configured.
    const locationSlug = body.locationSlug || "main";

    if (!classDate || !classType || !Array.isArray(memberIds) || memberIds.length === 0) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const date = classDayStart(classDate);
    if (!date) return NextResponse.json({ error: "classDate must be a date (YYYY-MM-DD)" }, { status: 400 });

    // Only this gym's members: memberIds come from the request body, and
    // Attendance has no Gym FK to stop cross-tenant rows (audit M4).
    const ownMembers = await prisma.member.findMany({
      where: { id: { in: memberIds.filter((m: unknown): m is string => typeof m === "string") }, gymId },
      select: { id: true },
    });
    const validIds = ownMembers.map((m) => m.id);
    if (validIds.length === 0) {
      return NextResponse.json({ error: "No members of this academy were selected" }, { status: 400 });
    }

    // Use createMany with skipDuplicates to handle members already checked in
    const result = await prisma.attendance.createMany({
      data: validIds.map((memberId) => ({
        memberId,
        classDate: date,
        classType,
        locationSlug,
        gymId,
      })),
      skipDuplicates: true,
    });

    logActivity({ gymId, action: "check_in", actorName: "Admin", meta: { count: result.count, classType, classDate } });

    // Fire streak-milestone pushes (5/10/25/50/100 classes) for each member
    // checked in. Fire-and-forget so the response stays fast.
    if (result.count > 0) {
      notifyStreakMilestonesForMembers(validIds, gymId).catch((e) =>
        console.error("[attendance_streak batch] failed:", e)
      );
    }

    return NextResponse.json({ count: result.count }, { status: 201 });
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

/** Undo one check-in (wrong student tapped). Scoped to this academy. */
export async function DELETE(req: NextRequest) {
  try {
    const { gymId } = await requireOwnerAccess();
    const body = await req.json().catch(() => ({}));
    const date = classDayStart(body.classDate);
    const { classType, memberId } = body;
    if (!date || typeof classType !== "string" || typeof memberId !== "string") {
      return NextResponse.json({ error: "classDate, classType and memberId required" }, { status: 400 });
    }
    const result = await prisma.attendance.deleteMany({
      where: { gymId, memberId, classType, classDate: date },
    });
    if (result.count > 0) {
      logActivity({ gymId, action: "check_in_removed", targetId: memberId, actorName: "Admin", meta: { classType, classDate: body.classDate } });
    }
    return NextResponse.json({ removed: result.count });
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
