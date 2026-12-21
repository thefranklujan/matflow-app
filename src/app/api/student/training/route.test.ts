import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  session: vi.fn(), student: vi.fn(), create: vi.fn(), count: vi.fn(),
  existing: vi.fn(), remove: vi.fn(), history: vi.fn(),
}));

vi.mock("@/lib/local-auth", () => ({ getSession: db.session }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    student: { findUnique: db.student },
    trainingSession: { create: db.create, count: db.count, findUnique: db.existing, deleteMany: db.remove, findMany: db.history },
  },
}));

import { POST, DELETE } from "./route";
import { trainingHistory } from "@/app/student/(portal)/training/history";
import { parseDateKey } from "@/lib/training-session";

const url = "https://localhost/api/student/training";
const log = { date: "2024-02-29", sessionType: "gi", requestId: "req-1" };
const student = { id: "stu-1", focusMove: "Knee cut", focusCue: "Heavy hips" };
const post = (body: unknown) => POST(new NextRequest(url, { method: "POST", body: JSON.stringify(body) }));
const remove = (query: string) => DELETE(new NextRequest(url + "?" + query, { method: "DELETE" }));

beforeEach(() => {
  vi.resetAllMocks();
  db.session.mockResolvedValue({ userType: "student", studentId: student.id });
  db.student.mockResolvedValue(student);
  db.create.mockImplementation(({ data }) => ({ ...data, id: "saved-id" }));
  db.count.mockResolvedValue(1);
  db.remove.mockResolvedValue({ count: 1 });
  db.history.mockResolvedValue([]);
});

describe("private training log", () => {
  it.each([
    null,
    { userType: "member", memberId: "mem-1", studentId: student.id },
    { userType: "student", memberId: "mem-1" },
    { userType: "student", studentId: student.id, impersonatorId: "admin" },
  ])("denies journal access for %j", async (session) => {
    db.session.mockResolvedValue(session);
    expect((await post(log)).status).toBe(401);
    expect((await remove("id=saved-id")).status).toBe(401);
    expect(await trainingHistory()).toBeNull();
    expect(db.student).not.toHaveBeenCalled();
    expect(db.history).not.toHaveBeenCalled();
    expect(db.create).not.toHaveBeenCalled();
    expect(db.remove).not.toHaveBeenCalled();
  });

  it("rejects a session for a student who no longer exists", async () => {
    db.student.mockResolvedValue(null);
    expect((await post(log)).status).toBe(401);
    expect(db.create).not.toHaveBeenCalled();
  });

  it("uses only the owner from the session and supports a first log with zero reps", async () => {
    const response = await post({ ...log, studentId: "other", notes: "  Try again  ", focusMove: "Knee cut", focusReps: 0 });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: "saved-id", studentId: student.id, requestId: log.requestId,
      date: "2024-02-29T00:00:00.000Z", duration: 60, notes: "Try again",
      focusMove: "Knee cut", focusReps: 0, milestone: { count: 1 },
    });
    expect(db.count).toHaveBeenCalledWith({ where: { studentId: student.id } });
  });

  it("keeps the basic log when the focus changed", async () => {
    const response = await post({ ...log, focusMove: "Armbar", focusReps: 8 });
    expect(await response.json()).toMatchObject({ id: "saved-id", focusMove: null, focusReps: null });
  });

  it("accepts earlier quick log timestamps and session names", async () => {
    const response = await post({ sessionType: "open mat", date: "2024-02-29T19:30:01.432Z" });
    expect(await response.json()).toMatchObject({ date: "2024-02-29T00:00:00.000Z", sessionType: "openmat", requestId: null });
  });

  it("validates date keys without normalizing impossible dates or accepting timestamps", () => {
    expect(parseDateKey("2024-02-29")?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
    expect(parseDateKey("2025-02-29")).toBeNull();
    expect(parseDateKey("2024-02-29T00:00:00Z")).toBeNull();
  });

  it.each([
    { date: "2025-02-29" }, { date: "9999-01-01" }, { date: "" }, { date: 7 },
    { date: "2024-01-01T25:61:00.000Z" }, { duration: 0 }, { duration: 1.5 },
    { rollsWon: -1 }, { rollsLost: "3" }, { notes: {} }, { partners: "a".repeat(501) },
    { sessionType: "unsupported" }, { requestId: {} }, { source: "unknown" },
    { focusReps: -1, focusMove: "Knee cut" }, { focusReps: 3 }, { requestId: "planner:2024-02-29" },
  ])("rejects invalid fields %j", async (fields) => {
    expect((await post({ ...log, ...fields })).status).toBe(400);
    expect(db.create).not.toHaveBeenCalled();
  });

  it("uses the authenticated student's unique key to recover from concurrent retries", async () => {
    db.create.mockRejectedValue({ code: "P2002" });
    db.existing.mockResolvedValue({ id: "existing-id" });
    const response = await post({ ...log, studentId: "another" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "existing-id", milestone: null });
    expect(db.existing).toHaveBeenCalledWith({ where: { studentId_requestId: { studentId: student.id, requestId: "req-1" } } });
    expect(db.count).not.toHaveBeenCalled();
  });

  it("reserves a per-day key only for planner completions", async () => {
    const response = await post({ ...log, source: "planner", sessionType: "class" });
    expect(await response.json()).toMatchObject({ requestId: "planner:2024-02-29", source: "planner" });
  });

  it("never deletes by day, including when two sessions share a date", async () => {
    expect((await remove("date=2024-02-29")).status).toBe(400);
    expect((await remove("date=2024-02-29&id=one")).status).toBe(400);
    expect(db.remove).not.toHaveBeenCalled();
    expect((await remove("id=one&studentId=other")).status).toBe(200);
    expect(db.remove).toHaveBeenCalledWith({ where: { id: "one", studentId: student.id } });
    db.remove.mockResolvedValue({ count: 0 });
    expect((await remove("id=not-owned")).status).toBe(404);
  });

  it("pages past 500 sessions with a stable order and searches only this student's history", async () => {
    db.history.mockResolvedValue(Array.from({ length: 21 }, (_, i) => ({ id: String(i), date: new Date("2024-02-29T19:00:00Z") })));
    const rows = await trainingHistory("  knee  ", 26);
    expect(db.history).toHaveBeenCalledWith(expect.objectContaining({
      where: { studentId: student.id, OR: expect.arrayContaining([{ notes: { contains: "knee", mode: "insensitive" } }]) },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: 520, take: 21,
    }));
    expect(rows?.entries).toHaveLength(20);
    expect(rows?.entries[0].date).toBe("2024-02-29");
    expect(rows?.hasMore).toBe(true);
  });
});
