import { NextRequest, NextResponse } from "next/server";
import { requireOwnerAccess, entitlementErrorBody } from "@/lib/owner-access";
import { prisma } from "@/lib/prisma";
import { sendBeltPromotion } from "@/lib/email";
import { logActivity } from "@/lib/activity-log";
import { notify } from "@/lib/push";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { gymId } = await requireOwnerAccess();

    const { id } = await params;
    const body = await req.json();
    const { beltRank, stripes, note } = body;

    if (!beltRank || typeof stripes !== "number") {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify member belongs to this gym
    const existing = await prisma.member.findFirst({ where: { id, gymId } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Academy-verified rank lives on THIS membership and its history. The
    // student's personal (self-reported) profile rank and other academies'
    // memberships are deliberately untouched. History row + current rank are
    // one transaction so they can never disagree.
    const beltProgress = await prisma.$transaction(async (tx) => {
      const row = await tx.beltProgress.create({
        data: {
          memberId: id,
          beltRank,
          stripes,
          note: note || null,
          awardedBy: "admin",
          gymId,
        },
      });
      await tx.member.update({ where: { id }, data: { beltRank, stripes } });
      return row;
    });

    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } });
    // A participant added by name only has no email to send to.
    if (existing.email) sendBeltPromotion(existing.email, `${existing.firstName} ${existing.lastName}`, beltRank, stripes, gym?.name || "Your Gym");
    notify({
      externalIds: [
        existing.clerkUserId,
        existing.studentId ? `student-${existing.studentId}` : "",
      ].filter(Boolean),
      kind: "belt_promotion",
      title: `Congrats, ${existing.firstName} 🥋`,
      body:
        stripes > 0
          ? `${beltRank.charAt(0).toUpperCase() + beltRank.slice(1)} belt, ${stripes} stripe${stripes === 1 ? "" : "s"}${gym?.name ? ` at ${gym.name}` : ""}.`
          : `${beltRank.charAt(0).toUpperCase() + beltRank.slice(1)} belt${gym?.name ? ` at ${gym.name}` : ""}.`,
      // Lands on the academy view that shows the changed verified rank.
      url: `/student/academy?gym=${encodeURIComponent(gymId)}#progress`,
      gymId,
    });
    logActivity({ gymId, action: "belt_promotion", actorName: "Admin", targetId: id, targetName: `${existing.firstName} ${existing.lastName}`, meta: { beltRank, stripes } });

    return NextResponse.json(beltProgress, { status: 201 });
  } catch (err) {
    const entitlement = entitlementErrorBody(err);
    if (entitlement) return NextResponse.json(entitlement, { status: 402 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
