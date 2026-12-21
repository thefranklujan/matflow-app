import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import FocusEditor from "./FocusEditor";

export default async function PracticePage() {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId) redirect("/sign-in");
  if (session.impersonatorId) return null;
  const student = await prisma.student.findUnique({
    where: { id: session.studentId }, select: { focusMove: true, focusCue: true },
  });
  if (!student) redirect("/sign-in");

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-white">Practice</h1>
      <FocusEditor initial={student.focusMove ? { move: student.focusMove, cue: student.focusCue } : null} />
      <Link href="/student/schedule" className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-medium hover:bg-white/5">
        <CalendarDays size={18} aria-hidden /> Plan my training week
      </Link>
    </div>
  );
}
