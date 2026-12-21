import { beforeEach, afterAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("@/test/integration")).nextHeadersMock);
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/integration")).testPrisma }));
vi.mock("@/lib/email", async () => (await import("@/test/integration")).emailMock);

import { cleanupFixtures, db, dbConfigured, jar, makeGym, makeStudentMember, req } from "@/test/integration";
import { createSession, type SessionUser } from "@/lib/local-auth";
import { PUT as save, DELETE as clear } from "@/app/api/student/practice/route";
import { POST as log, DELETE as undo } from "@/app/api/student/training/route";
import { POST as removeAccount } from "@/app/api/auth/account-delete/route";
import { GET as getNativeToken } from "@/app/api/auth/token/route";
import { POST as restore } from "@/app/api/auth/restore/route";
import { trainingHistory } from "@/app/student/(portal)/training/history";
import { validateFocus } from "@/lib/student-focus";
import { trainingWeek, dayOffset } from "@/lib/student-calendar";
import { computeStreaks } from "@/lib/streaks";

function signIn(id: string, overrides: Partial<SessionUser> = {}) {
  return createSession({
    userId: "student-" + id, studentId: id, userType: "student", name: "Student",
    email: "", role: "member", memberId: "", gymId: "", ...overrides,
  });
}
const update = (body: unknown) => save(req("/api/student/practice", { method: "PUT", body }));
const entry = { sessionType: "gi", date: "2025-01-01", requestId: "a", focusReps: 5, focusMove: "Knee cut pass" };
const record = (body = entry) => log(req("/api/student/training", { body }));

describe("practice fields and calendar days", () => {
  it("normalizes whitespace and counts Unicode characters", () => {
    expect(validateFocus({ move: " Knee  cut  pass  ", cue: " " })).toEqual({ ok: true, value: { move: "Knee cut pass", cue: null } });
    expect(validateFocus({ move: "🥋".repeat(80), cue: "a".repeat(160) }).ok).toBe(true);
    for (const bad of [null, {}, { move: " " }, { move: "a".repeat(81) }, { move: "x", cue: true }, { move: "x", cue: "a".repeat(161) }]) {
      expect(validateFocus(bad).ok).toBe(false);
    }
  });
  it("counts Monday weeks and distinct local days across month and daylight changes", () => {
    expect(trainingWeek("2025-03-09")[0]).toBe("2025-03-03");
    expect(trainingWeek("2025-03-10")[6]).toBe("2025-03-16");
    expect(dayOffset("2024-03-01", -1)).toBe("2024-02-29");
    expect(computeStreaks(["2024-12-31", "2025-01-01", "2025-01-01"], "2025-01-02"))
      .toEqual({ current: 2, longest: 2, thisMonth: 1 });
  });
});

describe.skipIf(!dbConfigured)("private student practice", () => {
  beforeEach(() => jar.clear());
  afterAll(cleanupFixtures);

  it("excludes anonymous, member-only and impersonated access", async () => {
    const { student } = await makeStudentMember((await makeGym()).id);
    expect((await update({ move: "armbar" })).status).toBe(401);
    for (const overrides of [{ userType: "member" as const }, { impersonatorId: "staff" }]) {
      await signIn(student.id, overrides);
      expect((await update({ move: "armbar" })).status).toBe(401);
      expect((await clear()).status).toBe(401);
      expect((await record()).status).toBe(401);
      expect(await trainingHistory()).toBeNull();
    }
    expect((await removeAccount(req("/api/auth/account-delete", { body: { confirmation: "DELETE" } }))).status).toBe(403);
    expect(await db().student.findUnique({ where: { id: student.id } })).toMatchObject({ focusMove: null });
  });

  it("limits native restore to a real student and stops after account deletion", async () => {
    const { student } = await makeStudentMember((await makeGym()).id);
    const headers = { "user-agent": "MatFlowNative" };
    const read = () => getNativeToken(req("/api/auth/token", { headers }));
    const resume = (token: string) => restore(req("/api/auth/restore", { body: { token }, headers }));
    await signIn(student.id, { impersonatorId: "support" });
    expect((await read()).status).toBe(401);
    expect((await resume(jar.get("matflow-session")!)).status).toBe(401);
    await signIn(student.id);
    expect((await getNativeToken(req("/api/auth/token"))).status).toBe(403);
    const response = await read();
    expect(response.headers.get("cache-control")).toContain("no-store");
    const { token } = await response.json();
    expect((await resume(token)).status).toBe(200);
    await update({ move: "Knee cut pass" });
    await record();
    const deleted = await removeAccount(req("/api/auth/account-delete", { body: { confirmation: "DELETE" } }));
    expect(deleted.status).toBe(200);
    expect(await db().trainingSession.count({ where: { studentId: student.id } })).toBe(0);
    expect((await resume(token)).status).toBe(401);
  });

  it("keeps one focus per student and the original reps when it changes", async () => {
    const gym = await makeGym();
    const { student: a } = await makeStudentMember(gym.id);
    const { student: b } = await makeStudentMember(gym.id);
    await signIn(a.id);
    expect((await update({ move: " Knee cut pass ", cue: "Elbow tight", studentId: b.id })).status).toBe(200);
    expect((await update({ move: " " })).status).toBe(400);
    const [first, retry] = await Promise.all([record(), record()]);
    expect([first.status, retry.status].sort()).toEqual([200, 201]);
    const original = await first.json();
    expect(original.id).toBe((await retry.json()).id);
    await update({ move: "Armbar" });
    expect((await clear()).status).toBe(200);
    const second = await (await record({ ...entry, requestId: "b" })).json();
    expect(second.focusReps).toBeNull();
    const del = (id: string) => undo(req("/api/student/training?id=" + id, { method: "DELETE" }));
    await signIn(b.id);
    expect((await del(original.id)).status).toBe(404);
    expect(await trainingHistory()).toMatchObject({ entries: [], focusMove: null });
    await signIn(a.id);
    expect((await del(second.id)).status).toBe(200);
    expect(await trainingHistory()).toMatchObject({ entries: [
      { id: original.id, focusMove: "Knee cut pass", focusReps: 5 },
    ], focusMove: null, focusCue: null });
  });
});
