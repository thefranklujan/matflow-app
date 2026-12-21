import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";

// A training log belongs to a person, independently of any academy membership.
export async function currentTrainingStudent() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) return null;
  return prisma.student.findUnique({
    where: { id: session.studentId },
    select: { id: true, focusMove: true, focusCue: true },
  });
}
