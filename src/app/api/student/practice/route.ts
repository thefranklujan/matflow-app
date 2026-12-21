import { NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { validateFocus } from "@/lib/student-focus";

async function save(req?: Request) {
  const session = await getSession();
  if (session?.userType !== "student" || !session.studentId || session.impersonatorId) {
    return NextResponse.json({ error: "Student sign-in required." }, { status: 401 });
  }
  const result = req ? validateFocus(await req.json().catch(() => null)) : null;
  if (result && !result.ok) return NextResponse.json({ errors: result.errors }, { status: 400 });
  const focus = result?.value ?? null;
  const { count } = await prisma.student.updateMany({
    where: { id: session.studentId },
    data: { focusMove: focus?.move ?? null, focusCue: focus?.cue ?? null },
  });
  if (!count) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  return NextResponse.json({ focus });
}

export function PUT(request: Request) {
  return save(request);
}

export function DELETE() {
  return save();
}
