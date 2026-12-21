import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { VALID_MEMBERSHIP } from "@/lib/student-membership";

// The old switches defaulted to true. Neither is evidence of consent alone.
// Bind both sides of sharing to the specific membership each student chose.
export async function studentSharing() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) return null;
  const { studentId, memberId, gymId } = session;
  const me = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      shareSchedule: true, showFriendsSchedule: true, sharingOptInAt: true, sharingMemberId: true,
      memberships: {
        where: { id: memberId || "", gymId: gymId || "", ...VALID_MEMBERSHIP },
        select: { id: true, gym: { select: { name: true } } },
      },
    },
  });
  if (!me) return null;
  const member = memberId && gymId ? me.memberships[0] : null;
  const hasConsent = !!me.sharingOptInAt;
  const enabled = !!member && hasConsent && me.shareSchedule && me.showFriendsSchedule
    && me.sharingMemberId === member.id;

  const members = enabled ? await prisma.member.findMany({
    where: {
      gymId, ...VALID_MEMBERSHIP,
      student: {
        shareSchedule: true, showFriendsSchedule: true,
        sharingOptInAt: { not: null }, sharingMemberId: { not: null },
      },
    },
    select: {
      id: true,
      student: { select: { id: true, firstName: true, lastName: true, sharingMemberId: true } },
    },
  }) : [];

  const participants = members.flatMap(({ id, student }) => {
    if (student?.sharingMemberId !== id) return [];
    const initial = student.lastName.trim().slice(0, 1);
    return [{ id: student.id, name: initial ? `${student.firstName} ${initial}.` : student.firstName }];
  });

  // The viewer must still be in this same opt-in pool on the second read.
  const included = participants.some((p) => p.id === studentId);
  return {
    studentId,
    membership: member ? { id: member.id, gymName: member.gym.name } : null,
    hasConsent,
    enabled: included,
    participants: included ? participants : [],
  };
}
