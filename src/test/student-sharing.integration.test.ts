import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", async () => (await import("@/test/integration")).nextHeadersMock);
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/integration")).testPrisma }));
vi.mock("@/lib/email", async () => (await import("@/test/integration")).emailMock);

import { cleanupFixtures, db, dbConfigured, jar, makeGym, makeStudentMember, req, tag } from "@/test/integration";
import { createSession, type SessionUser } from "@/lib/local-auth";
import { studentSharing } from "@/lib/student-sharing";
import { POST as visibility } from "@/app/api/student/visibility/route";
import { GET as profile, PATCH as editProfile } from "@/app/api/student/profile/route";
import { POST as plan, DELETE as clear } from "@/app/api/student/training-plan/route";
import SchedulePage from "@/app/student/(portal)/schedule/page";
import LeaderboardPage from "@/app/student/(portal)/leaderboard/page";

type Person = Awaited<ReturnType<typeof makeStudentMember>>;
function signIn({ student, member }: Person, overrides: Partial<SessionUser> = {}) {
  return createSession({
    studentId: student.id, userId: "student-" + student.id, email: student.email,
    role: "member", userType: "student", name: student.firstName,
    memberId: member.id, gymId: member.gymId, ...overrides,
  });
}

const choose = (sharing: boolean, memberId?: string) =>
  visibility(req("/api/student/visibility", { body: { sharing, memberId } }));

describe.skipIf(!dbConfigured)("Student sharing and private schedules", () => {
  beforeEach(() => jar.clear());
  afterAll(cleanupFixtures);

  it("keeps solo profiles private even with a nomination or matching gym label", async () => {
    const gym = await makeGym();
    const solo = await makeStudentMember(gym.id);
    const studentId = solo.student.id;
    expect(solo.student).toMatchObject({ shareSchedule: false, showFriendsSchedule: false, sharingOptInAt: null });
    await db().gymNomination.create({ data: { studentId, gymName: gym.name } });
    await signIn(solo, { memberId: "", gymId: "" });
    expect((await (await profile()).json()).profile.homeGym).toBeNull();
    expect((await db().student.findUniqueOrThrow({ where: { id: studentId } })).homeGym).toBeNull();
    const patch = await editProfile(req("/api/student/profile", {
      method: "PATCH", body: { homeGym: gym.name, shareSchedule: true, sharingMemberId: solo.member.id },
    }));
    expect(patch.status).toBe(200);
    expect(await studentSharing()).toMatchObject({ membership: null, participants: [], hasConsent: false });
    expect((await choose(true, solo.member.id)).status).toBe(403);
    expect((await visibility(req("/api/student/visibility", { body: { shareSchedule: true } }))).status).toBe(400);
    expect((await SchedulePage()).props.friendPlans).toEqual([]);
  });

  it("requires mutual fresh consent and the exact active membership, on both pages", async () => {
    const gym = await makeGym();
    const other = await makeGym();
    const viewer = await makeStudentMember(gym.id, { student: { homeGym: gym.name } });
    const teammate = await makeStudentMember(gym.id, { student: { firstName: "Visible", lastName: "Teammate" } });
    const outsider = await makeStudentMember(other.id, { student: { firstName: "Outsider", homeGym: gym.name } });
    const legacy = await makeStudentMember(gym.id, {
      student: { firstName: "Legacy", shareSchedule: true, showFriendsSchedule: true },
    });
    // Even a second valid membership cannot move the outsider's consent between gyms.
    await db().member.create({ data: {
      clerkUserId: "member-" + tag(), gymId: gym.id, studentId: outsider.student.id,
      firstName: "Outsider", lastName: "Student",
    } });
    const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    for (const person of [teammate, outsider, legacy]) {
      await signIn(person);
      if (person !== legacy) expect((await choose(true, person.member.id)).status).toBe(200);
      const data = { studentId: person.student.id, date: new Date(day) };
      await db().studentTrainingPlan.create({ data: { ...data, gym: "Private label", noon: true } });
      await db().trainingSession.create({ data: { ...data, sessionType: "gi", notes: "Private journal" } });
    }
    await signIn(viewer);
    expect((await studentSharing())?.participants).toEqual([]);
    expect((await choose(true, outsider.member.id)).status).toBe(403);
    expect((await choose(true, viewer.member.id)).status).toBe(200);
    expect((await SchedulePage()).props.friendPlans).toEqual([
      { date: day, morning: false, noon: true, afternoon: false, friendName: "Visible T." },
    ]);
    const board = JSON.stringify((await LeaderboardPage()).props);
    expect(board).toContain("Visible T.");
    expect(board).not.toMatch(/Legacy|Outsider|Private journal|Teammate/);

    await db().member.update({ where: { id: teammate.member.id }, data: { approved: false } });
    expect((await SchedulePage()).props.friendPlans).toEqual([]);
    expect(JSON.stringify((await LeaderboardPage()).props)).not.toContain("Visible T.");
    await db().member.update({ where: { id: viewer.member.id }, data: { active: false } });
    expect((await studentSharing())?.enabled).toBe(false);
    expect((await choose(true, viewer.member.id)).status).toBe(403);
    await signIn(viewer, { memberId: "", gymId: "" });
    expect((await choose(false)).status).toBe(200);
    expect(await studentSharing()).toMatchObject({ enabled: false, hasConsent: false });
  });

  it("keeps plan edits scoped to the student and rejects impersonation and invalid dates", async () => {
    const gym = await makeGym();
    const student = await makeStudentMember(gym.id);
    const other = await makeStudentMember(gym.id);
    const body = { date: "2028-02-29", morning: true, noon: false, afternoon: false, studentId: other.student.id };
    const path = "/api/student/training-plan";
    await signIn(student, { impersonatorId: "platform-admin" });
    expect(await studentSharing()).toBeNull();
    expect((await choose(true, student.member.id)).status).toBe(401);
    expect((await profile()).status).toBe(401);
    expect((await editProfile(req("/api/student/profile", { method: "PATCH", body: { firstName: "Bad" } }))).status).toBe(401);
    expect((await plan(req(path, { body }))).status).toBe(401);
    await signIn(student);
    expect((await plan(req(path, { body: { ...body, date: "2028-02-30" } }))).status).toBe(400);
    expect((await plan(req(path, { body }))).status).toBe(200);
    await signIn(other);
    expect((await clear(req(path + "?date=2028-02-29", { method: "DELETE" }))).status).toBe(200);
    const rows = await db().studentTrainingPlan.findMany({ where: { studentId: student.student.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].date.toISOString()).toBe("2028-02-29T00:00:00.000Z");
  });
});
