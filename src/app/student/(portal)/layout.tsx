import type { Viewport } from "next";
import { getSession } from "@/lib/local-auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import StudentShell from "./StudentShell";
import ViewingStudentBanner from "@/components/layout/ViewingStudentBanner";
import ProximityPing from "@/components/student/ProximityPing";

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#101112" };

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.userType !== "student" || !session.studentId) redirect("/app");

  // A signed support session can exit, but cannot display the student's journal.
  if (session.impersonatorId) {
    return <>
      <ViewingStudentBanner studentName={session.name} />
      <p className="mx-auto max-w-lg p-8">Only the student can open their private training journal.</p>
    </>;
  }

  const student = await prisma.student.findUnique({
    where: { id: session.studentId },
    select: { firstName: true, lastName: true, beltRank: true, stripes: true, avatarUrl: true },
  });
  if (!student) redirect("/sign-in");

  return (
    <StudentShell {...student}>
      {children}
      <ProximityPing />
    </StudentShell>
  );
}
