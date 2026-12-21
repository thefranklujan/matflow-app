export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { currentTrainingStudent } from "@/lib/training-student";
import { prisma } from "@/lib/prisma";
import { SESSION_LIMITS, trainingDate, trainingSessionType } from "@/lib/training-session";

const milestones: Record<number, string> = {
  1: "First session!",
  10: "10 sessions",
  25: "25 sessions",
  50: "Half century",
  100: "Century club",
  250: "250 sessions",
  500: "500 sessions",
};

function validInt(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function validText(value: unknown, max: number): value is string | null | undefined {
  return value == null || (typeof value === "string" && value.length <= max && !value.includes("\0"));
}

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  const student = await currentTrainingStudent();
  if (!student) return error("Unauthorized", 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return error("Invalid session.");
  const { duration = 60, sessionType, techniques, partners, notes, rollsWon = 0, rollsLost = 0,
    source, requestId, focusMove, focusReps } = body as Record<string, unknown>;
  const date = trainingDate(body.date);
  // UTC+14 is the furthest ahead a student's calendar can be.
  if (!date || date.getTime() > Date.now() + 14 * 3600000) return error("Choose a valid training day.");
  const type = typeof sessionType === "string" && trainingSessionType(sessionType);
  if (!type) return error("Choose a session type.");
  if (!validInt(duration, 1, SESSION_LIMITS.duration)) return error("Enter 1 to 1440 minutes.");
  if (!validInt(rollsWon, 0, SESSION_LIMITS.rolls) || !validInt(rollsLost, 0, SESSION_LIMITS.rolls)) {
    return error("Enter whole numbers from 0 to 999 for rolls.");
  }
  if (!validText(techniques, SESSION_LIMITS.techniques) || !validText(partners, SESSION_LIMITS.partners) ||
      !validText(notes, SESSION_LIMITS.notes)) return error("Check your session details.");
  if (source != null && source !== "planner") return error("Invalid session source.");
  if (requestId != null && (typeof requestId !== "string" || !/^[\w:-]{1,128}$/.test(requestId) ||
      (source !== "planner" && requestId.startsWith("planner:")))) return error("Invalid request ID.");
  if (focusReps != null && (!validInt(focusReps, 0, SESSION_LIMITS.reps) ||
      !validText(focusMove, 500) || !focusMove?.trim())) return error("Check the focus and reps.");

  // A stale practice card must never attribute old reps to a new move.
  const includeFocus = focusReps != null && student.focusMove && student.focusMove === focusMove;
  const studentId = student.id;
  const key = source === "planner" ? "planner:" + date.toISOString().slice(0, 10) : requestId ?? null;
  const data = {
    studentId, date, duration, sessionType: type.value,
    techniques: techniques?.trim() || null,
    partners: partners?.trim() || null,
    notes: notes?.trim() || null,
    rollsWon, rollsLost,
    source: source ?? null,
    requestId: key,
    focusMove: includeFocus ? student.focusMove : null,
    focusReps: includeFocus ? Number(focusReps) : null,
  };

  let entry;
  try {
    entry = await prisma.trainingSession.create({ data });
  } catch (err) {
    // The unique index arbitrates simultaneous submissions. Only replay
    // the exact entry owned by this student, even if another student used the key.
    if (!key || !(err && typeof err === "object" && "code" in err && err.code === "P2002")) throw err;
    const previous = await prisma.trainingSession.findUnique({
      where: { studentId_requestId: { studentId, requestId: key } },
    });
    if (!previous) throw err;
    return NextResponse.json({ ...previous, milestone: null });
  }

  const total = await prisma.trainingSession.count({ where: { studentId } });
  const milestone = milestones[total] ? { count: total, label: milestones[total] } : null;
  return NextResponse.json({ ...entry, milestone }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const student = await currentTrainingStudent();
  if (!student) return error("Unauthorized", 401);
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id?.trim() || id.length > 128 || id.includes("\0") || searchParams.has("date")) {
    return error("A single session ID is required.");
  }
  const result = await prisma.trainingSession.deleteMany({ where: { id, studentId: student.id } });
  if (!result.count) return error("Session not found.", 404);
  return NextResponse.json({ success: true });
}
