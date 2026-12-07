/**
 * First-class workflow: an owner adds a participant by name, takes and
 * corrects attendance, then the student connects their own account through
 * the owner's personal link without a duplicate roster entry or extra seat.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { randomUUID } from "crypto";

vi.mock("next/headers", async () => (await import("@/test/integration")).nextHeadersMock);
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/integration")).testPrisma }));
vi.mock("@/lib/email", async () => (await import("@/test/integration")).emailMock);

import {
  db, dbConfigured, jar, req, params, cleanupFixtures, makeGym, makeOwner, makeStudentMember, email, trackEmail,
} from "@/test/integration";
import { createSession, joinGymAsStudent, registerStudent } from "@/lib/local-auth";
import { POST as addMember } from "@/app/api/admin/members/route";
import { POST as claimLink } from "@/app/api/admin/members/[id]/claim-link/route";
import { POST as claim } from "@/app/api/student/claim/route";
import { GET as getAttendance, POST as postAttendance, DELETE as deleteAttendance } from "@/app/api/admin/attendance/route";
import { previewClaim, claimParticipant, issueClaimLink, RosterError } from "@/lib/roster-participant";

type Owner = { id: string; gymId: string; clerkUserId: string; email: string | null; firstName: string; lastName: string };

async function signInOwner(o: Owner) {
  jar.clear();
  await createSession({
    userId: o.clerkUserId, email: o.email!, name: `${o.firstName} ${o.lastName}`,
    role: "admin", gymId: o.gymId, memberId: o.id, userType: "member",
  });
}

async function signInStudent(student: { id: string; email: string }) {
  jar.clear();
  await createSession({
    userId: `student-${student.id}`, email: student.email, name: "Sam Student", role: "member",
    gymId: "", memberId: "", userType: "student", studentId: student.id,
  });
}

const tokenOf = (path: string) => path.split("/").pop()!;
const activeCount = (gymId: string) => db().member.count({ where: { gymId, active: true } });

describe.skipIf(!dbConfigured)("owner adds a participant by name and the student claims it", () => {
  let gym: { id: string; slug: string; name: string };
  let owner: Owner;

  beforeAll(async () => {
    gym = await makeGym();
    owner = await makeOwner(gym.id);
  });
  beforeEach(async () => {
    await signInOwner(owner);
  });
  afterAll(async () => {
    jar.clear();
    await cleanupFixtures();
  });

  it("adds a name-only participant who takes a seat, with no invented email", async () => {
    const before = await activeCount(gym.id);
    const res = await addMember(req("/api/admin/members", { body: { firstName: "  Nina ", lastName: "Nameonly" } }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const row = await db().member.findUniqueOrThrow({ where: { id: body.id } });
    expect(row).toMatchObject({ firstName: "Nina", lastName: "Nameonly", email: null, studentId: null, passwordHash: null, active: true, approved: true });
    expect(await activeCount(gym.id)).toBe(before + 1);
  });

  it("rejects a blank name and a duplicate email on this roster", async () => {
    expect((await addMember(req("/api/admin/members", { body: { firstName: "  " } }))).status).toBe(400);
    const addr = email("dup");
    expect((await addMember(req("/api/admin/members", { body: { firstName: "A", email: addr } }))).status).toBe(201);
    const dup = await addMember(req("/api/admin/members", { body: { firstName: "B", email: addr.toUpperCase() } }));
    expect(dup.status).toBe(409);
    expect((await dup.json()).code).toBe("DUPLICATE_EMAIL");
  });

  it("a student cannot add participants", async () => {
    const { student } = await makeStudentMember(gym.id);
    await signInStudent(student);
    const res = await addMember(req("/api/admin/members", { body: { firstName: "Sneaky" } }));
    expect(res.status).not.toBe(201);
    expect(await db().member.count({ where: { gymId: gym.id, firstName: "Sneaky" } })).toBe(0);
  });

  it("refuses the add when the roster is full", async () => {
    const full = await makeGym();
    const fullOwner = await makeOwner(full.id);
    await db().member.createMany({
      data: Array.from({ length: 99 }, (_, i) => ({
        gymId: full.id, clerkUserId: `roster-${randomUUID()}`, firstName: `P${i}`, lastName: "Fill",
      })),
    });
    expect(await activeCount(full.id)).toBe(100);
    await signInOwner(fullOwner);
    const res = await addMember(req("/api/admin/members", { body: { firstName: "One", lastName: "Toomany" } }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("ROSTER_FULL");
    expect(await activeCount(full.id)).toBe(100);
  });

  it("records, reads and undoes attendance for a name-only participant on the academy's day", async () => {
    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Roll", lastName: "Call" } }))).json();
    const day = "2026-12-04";

    const saved = await postAttendance(req("/api/admin/attendance", { body: { classDate: day, classType: "gi", memberIds: [id] } }));
    expect(saved.status).toBe(201);
    // Saving the same person twice never double counts.
    const again = await postAttendance(req("/api/admin/attendance", { body: { classDate: day, classType: "gi", memberIds: [id] } }));
    expect((await again.json()).count).toBe(0);

    const row = await db().attendance.findFirstOrThrow({ where: { memberId: id } });
    expect(row.classDate.toISOString()).toBe(`${day}T00:00:00.000Z`);

    const list = await (await getAttendance(req(`/api/admin/attendance?classDate=${day}&classType=gi`))).json();
    expect(list.map((r: { memberId: string }) => r.memberId)).toContain(id);
    // The next day is a different class day.
    const next = await (await getAttendance(req(`/api/admin/attendance?classDate=2026-12-05&classType=gi`))).json();
    expect(next.map((r: { memberId: string }) => r.memberId)).not.toContain(id);

    const undo = await deleteAttendance(req("/api/admin/attendance", { method: "DELETE", body: { classDate: day, classType: "gi", memberId: id } }));
    expect((await undo.json()).removed).toBe(1);
    expect(await db().attendance.count({ where: { memberId: id } })).toBe(0);

    expect((await getAttendance(req(`/api/admin/attendance?classDate=12/04/2026&classType=gi`))).status).toBe(400);
  });

  it("cannot undo another academy's check-in", async () => {
    const other = await makeGym();
    const { member } = await makeStudentMember(other.id);
    await db().attendance.create({
      data: { gymId: other.id, memberId: member.id, classDate: new Date("2026-12-04T00:00:00.000Z"), classType: "gi", locationSlug: "main" },
    });
    const res = await deleteAttendance(req("/api/admin/attendance", { method: "DELETE", body: { classDate: "2026-12-04", classType: "gi", memberId: member.id } }));
    expect((await res.json()).removed).toBe(0);
    expect(await db().attendance.count({ where: { memberId: member.id } })).toBe(1);
  });

  it("a new student signs up with the same email and claims the entry: same id, history kept, no extra seat", async () => {
    const addr = email("claimer");
    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Cara", lastName: "Claim", email: addr } }))).json();
    await postAttendance(req("/api/admin/attendance", { body: { classDate: "2026-12-01", classType: "gi", memberIds: [id] } }));

    const link = await (await claimLink(req(`/api/admin/members/${id}/claim-link`, { method: "POST" }), params({ id }))).json();
    expect(link.path).toMatch(/^\/claim\/[A-Za-z0-9_-]+$/);
    const token = tokenOf(link.path);
    const stored = await db().member.findUniqueOrThrow({ where: { id } });
    expect(stored.claimTokenHash).not.toBe(token); // only the hash is stored
    expect(await previewClaim(token)).toMatchObject({ state: "open", firstName: "Cara", gymName: gym.name });

    // The hand-added roster entry is not an account: sign-up is allowed.
    const student = await registerStudent({ email: addr, password: "Claimer-Passw0rd!", firstName: "Cara", lastName: "Claim" });
    const seats = await activeCount(gym.id);

    await signInStudent(student);
    const res = await claim(req("/api/student/claim", { body: { token } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ memberId: id, gymId: gym.id, alreadyLinked: false });

    const linked = await db().member.findUniqueOrThrow({ where: { id } });
    expect(linked).toMatchObject({ studentId: student.id, claimTokenHash: null, passwordHash: null });
    expect(await db().attendance.count({ where: { memberId: id } })).toBe(1);
    expect(await db().member.count({ where: { gymId: gym.id, email: addr } })).toBe(1);
    expect(await activeCount(gym.id)).toBe(seats);

    // The link is single use.
    expect((await previewClaim(token)).state).toBe("invalid");
    expect((await claim(req("/api/student/claim", { body: { token } }))).status).toBe(404);
  });

  it("an existing student claims a name-only entry and its missing email is filled from the account", async () => {
    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Eli", lastName: "Existing" } }))).json();
    const { path } = await issueClaimLink(gym.id, id);
    const addr = trackEmail(`existing-${randomUUID().slice(0, 8)}@p0.matflow.test`);
    const student = await db().student.create({ data: { email: addr, firstName: "Eli", lastName: "Existing", passwordHash: "x" } });

    const result = await claimParticipant(tokenOf(path), student.id);
    expect(result).toMatchObject({ memberId: id, alreadyLinked: false });
    expect(await db().member.findUniqueOrThrow({ where: { id } })).toMatchObject({ studentId: student.id, email: addr });
  });

  it("refuses expired, replaced and unknown links, and staff sessions", async () => {
    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Old", lastName: "Link" } }))).json();
    const student = await db().student.create({
      data: { email: trackEmail(`late-${randomUUID().slice(0, 8)}@p0.matflow.test`), firstName: "L", lastName: "Ate", passwordHash: "x" },
    });

    const first = await issueClaimLink(gym.id, id);
    const second = await issueClaimLink(gym.id, id);
    await expect(claimParticipant(tokenOf(first.path), student.id)).rejects.toMatchObject({ code: "LINK_INVALID" });

    const past = new Date(Date.now() + 15 * 24 * 3600 * 1000);
    await expect(claimParticipant(tokenOf(second.path), student.id, past)).rejects.toMatchObject({ code: "LINK_EXPIRED" });
    expect((await previewClaim(tokenOf(second.path), past)).state).toBe("expired");
    await expect(claimParticipant("not-a-real-token-value", student.id)).rejects.toBeInstanceOf(RosterError);

    // The owner's own session cannot claim.
    const res = await claim(req("/api/student/claim", { body: { token: tokenOf(second.path) } }));
    expect(res.status).toBe(401);
    expect((await db().member.findUniqueOrThrow({ where: { id } })).studentId).toBeNull();
  });

  it("will not link a student who is already on this roster or at another academy", async () => {
    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Dup", lastName: "Here" } }))).json();
    const { student } = await makeStudentMember(gym.id);
    await expect(claimParticipant(tokenOf((await issueClaimLink(gym.id, id)).path), student.id))
      .rejects.toMatchObject({ code: "STUDENT_ALREADY_HERE" });

    const elsewhere = await makeGym();
    const { student: s2 } = await makeStudentMember(elsewhere.id);
    await expect(claimParticipant(tokenOf((await issueClaimLink(gym.id, id)).path), s2.id))
      .rejects.toMatchObject({ code: "STUDENT_AT_OTHER_GYM" });
    expect((await db().member.findUniqueOrThrow({ where: { id } })).studentId).toBeNull();
  });

  it("no link for the owner, a linked student, or another academy's member", async () => {
    await expect(issueClaimLink(gym.id, owner.id)).rejects.toMatchObject({ code: "NOT_CLAIMABLE" });
    const { member } = await makeStudentMember(gym.id);
    await expect(issueClaimLink(gym.id, member.id)).rejects.toMatchObject({ code: "ALREADY_LINKED" });
    const other = await makeGym();
    const { id } = await (async () => {
      const o = await makeOwner(other.id);
      await signInOwner(o);
      return (await addMember(req("/api/admin/members", { body: { firstName: "Theirs" } }))).json();
    })();
    await signInOwner(owner);
    const res = await claimLink(req(`/api/admin/members/${id}/claim-link`, { method: "POST" }), params({ id }));
    expect(res.status).toBe(404);
  });

  it("the invite link points a matching email to the personal link instead of failing on a duplicate", async () => {
    const addr = email("invitee");
    await addMember(req("/api/admin/members", { body: { firstName: "Ivy", lastName: "Invite", email: addr } }));
    const student = await registerStudent({ email: addr, password: "Invitee-Passw0rd!", firstName: "Ivy", lastName: "Invite" });
    await expect(joinGymAsStudent(student.id, gym.slug)).rejects.toThrow(/personal link/);
    expect(await db().member.count({ where: { gymId: gym.id, email: addr } })).toBe(1);
  });

  it("matches an existing mixed-case email on the roster as a duplicate", async () => {
    const addr = email("mixed");
    await db().member.create({
      data: { gymId: gym.id, clerkUserId: `legacy-${randomUUID()}`, email: addr.toUpperCase(), firstName: "Old", lastName: "Case", beltRank: "white", approved: true, active: true },
    });
    const dup = await addMember(req("/api/admin/members", { body: { firstName: "New", email: addr } }));
    expect(dup.status).toBe(409);
  });

  it("never links a row that already has its own password, even if it changed after the link was made", async () => {
    const withLogin = await db().member.create({
      data: { gymId: gym.id, clerkUserId: `local-${randomUUID()}`, email: email("haslogin"), passwordHash: "x", firstName: "Has", lastName: "Login", beltRank: "white", approved: true, active: true },
    });
    await expect(issueClaimLink(gym.id, withLogin.id)).rejects.toMatchObject({ code: "NOT_CLAIMABLE" });

    const { id } = await (await addMember(req("/api/admin/members", { body: { firstName: "Later" } }))).json();
    const { token } = await issueClaimLink(gym.id, id);
    await db().member.update({ where: { id }, data: { passwordHash: "x" } });
    const student = await registerStudent({ email: email("later"), password: "Later-Passw0rd!", firstName: "L", lastName: "Ater" });
    await expect(claimParticipant(token, student.id)).rejects.toMatchObject({ code: "LINK_INVALID" });
    expect((await db().member.findUniqueOrThrow({ where: { id } })).studentId).toBeNull();
  });

  it("no link for any owner-flagged or owner-marked row, even one that is not the gym's main owner", async () => {
    const base = { gymId: gym.id, firstName: "Co", lastName: "Owner", beltRank: "black", approved: true, active: true };
    const flagged = await db().member.create({ data: { ...base, clerkUserId: `local-${randomUUID()}`, isOwner: true } });
    const marked = await db().member.create({ data: { ...base, clerkUserId: `demo-owner-${randomUUID()}` } });
    await expect(issueClaimLink(gym.id, flagged.id)).rejects.toMatchObject({ code: "NOT_CLAIMABLE" });
    await expect(issueClaimLink(gym.id, marked.id)).rejects.toMatchObject({ code: "NOT_CLAIMABLE" });
    await db().member.deleteMany({ where: { id: { in: [flagged.id, marked.id] } } });
  });

  it("an owner row marked only by its registration id still counts as a sign-in identity", async () => {
    const addr = email("markedowner");
    await db().member.create({
      data: { gymId: gym.id, clerkUserId: `owner-${randomUUID()}`, email: addr, firstName: "Marked", lastName: "Owner", beltRank: "black", approved: true, active: true },
    });
    await expect(
      registerStudent({ email: addr, password: "Attacker-Passw0rd!", firstName: "X", lastName: "Y" }),
    ).rejects.toThrow(/already exists/);
  });

  it("an owner's email still cannot be registered as a student", async () => {
    await expect(
      registerStudent({ email: owner.email!, password: "Attacker-Passw0rd!", firstName: "X", lastName: "Y" }),
    ).rejects.toThrow(/already exists/);
  });
});
