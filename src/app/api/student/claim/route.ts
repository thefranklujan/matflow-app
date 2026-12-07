import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/local-auth";
import { claimParticipant, RosterError } from "@/lib/roster-participant";
import { logActivity } from "@/lib/activity-log";

/** A signed-in student links their account to the roster entry a personal link names. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session?.studentId || session.userType !== "student" || session.impersonatorId) {
    return NextResponse.json({ error: "Sign in with your student account first.", code: "SIGN_IN" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === "string" ? body.token : "";
  try {
    const result = await claimParticipant(token, session.studentId);
    if (!result.alreadyLinked) {
      logActivity({ gymId: result.gymId, action: "member_claimed", targetId: result.memberId, actorName: session.name });
    }
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof RosterError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not link your account. Try again." }, { status: 500 });
  }
}
