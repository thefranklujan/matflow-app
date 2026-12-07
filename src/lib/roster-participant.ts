/**
 * Roster participants an owner adds by hand, and the personal link a student
 * uses to claim one.
 *
 * An owner can add someone with only a name. The participant is a normal
 * Member row: attendance, belts and waivers all reference its id. It has no
 * login and, unless the owner typed one, no email. No email is ever invented.
 *
 * To connect that row to a student's app account, the owner issues a personal
 * claim link. Only the SHA-256 of the token is stored. Claiming requires a
 * signed-in student who opens that link; a matching name or email alone never
 * links anyone. Linking consumes no extra roster place.
 */
import { createHash, randomBytes, randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { lockMemberCapacity, assertSeatAvailable } from "@/lib/member-capacity";
import { BELT_RANKS } from "@/lib/constants";
import { isGymOwner, hasOwnerMarker } from "@/lib/gym-owner";

export const CLAIM_LINK_DAYS = 14;
const NAME_MAX = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class RosterError extends Error {
  constructor(
    public code:
      | "INVALID_NAME"
      | "INVALID_EMAIL"
      | "INVALID_BELT"
      | "DUPLICATE_EMAIL"
      | "NOT_FOUND"
      | "ALREADY_LINKED"
      | "NOT_CLAIMABLE"
      | "LINK_INVALID"
      | "LINK_EXPIRED"
      | "ALREADY_CLAIMED"
      | "STUDENT_AT_OTHER_GYM"
      | "STUDENT_ALREADY_HERE",
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "RosterError";
  }
}

function cleanName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, NAME_MAX) : "";
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface AddParticipantInput {
  gymId: string;
  firstName: unknown;
  lastName: unknown;
  email?: unknown;
  beltRank?: unknown;
}

/** Add a participant by name. Takes a roster place under the gym's capacity lock. */
export async function addParticipant(input: AddParticipantInput) {
  const firstName = cleanName(input.firstName);
  const lastName = cleanName(input.lastName);
  if (!firstName) throw new RosterError("INVALID_NAME", "First name is required.", 400);

  let email: string | null = null;
  if (typeof input.email === "string" && input.email.trim()) {
    email = input.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new RosterError("INVALID_EMAIL", "That email doesn't look right.", 400);
  }

  const beltRank = typeof input.beltRank === "string" && input.beltRank ? input.beltRank : "white";
  if (!BELT_RANKS.some((b) => b.value === beltRank)) {
    throw new RosterError("INVALID_BELT", "Unknown belt.", 400);
  }

  return prisma.$transaction(async (tx) => {
    await lockMemberCapacity(tx, input.gymId);
    if (email) {
      const taken = await tx.member.findFirst({
        where: { gymId: input.gymId, email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });
      if (taken) throw new RosterError("DUPLICATE_EMAIL", "Someone on your roster already has that email.", 409);
    }
    await assertSeatAvailable(tx, input.gymId);
    return tx.member.create({
      data: {
        gymId: input.gymId,
        clerkUserId: `roster-${randomUUID()}`,
        email,
        firstName,
        lastName,
        beltRank,
        stripes: 0,
        approved: true,
        active: true,
      },
      select: { id: true, firstName: true, lastName: true, email: true, beltRank: true },
    });
  });
}

/**
 * Issue (or reissue) a participant's personal claim link. Reissuing replaces
 * the previous link, so an old link stops working. Returns the raw token once.
 */
export async function issueClaimLink(gymId: string, memberId: string, now = new Date()) {
  const member = await prisma.member.findFirst({
    where: { id: memberId, gymId },
    select: { id: true, gymId: true, clerkUserId: true, studentId: true, passwordHash: true, isOwner: true, isPlatformAdmin: true, active: true, approved: true },
  });
  if (!member) throw new RosterError("NOT_FOUND", "Participant not found.", 404);
  if (member.studentId) throw new RosterError("ALREADY_LINKED", "This person already has an app account linked.", 409);
  // A row with its own password is already someone's login: never hand it to another account.
  if (member.passwordHash || member.isPlatformAdmin || member.isOwner || hasOwnerMarker(member.clerkUserId) || !member.active || !member.approved || (await isGymOwner(member))) {
    throw new RosterError("NOT_CLAIMABLE", "Only an active participant without an app account can get a link.", 409);
  }

  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now.getTime() + CLAIM_LINK_DAYS * 24 * 60 * 60 * 1000);
  await prisma.member.update({
    where: { id: member.id },
    data: { claimTokenHash: hashClaimToken(token), claimTokenExpiresAt: expiresAt },
  });
  return { token, path: `/claim/${token}`, expiresAt };
}

/** What the claim page may show before sign-in: academy and first name only. */
export async function previewClaim(token: string, now = new Date()) {
  if (!token || token.length > 100) return { state: "invalid" as const };
  const member = await prisma.member.findUnique({
    where: { claimTokenHash: hashClaimToken(token) },
    select: {
      firstName: true,
      studentId: true,
      claimTokenExpiresAt: true,
      gym: { select: { id: true, name: true } },
    },
  });
  if (!member) return { state: "invalid" as const };
  if (member.studentId) return { state: "claimed" as const, gymName: member.gym.name };
  if (!member.claimTokenExpiresAt || member.claimTokenExpiresAt <= now) {
    return { state: "expired" as const, gymName: member.gym.name };
  }
  return { state: "open" as const, gymId: member.gym.id, gymName: member.gym.name, firstName: member.firstName };
}

/**
 * Link a signed-in student to the participant the token names. Idempotent for
 * the same student. Never touches passwords, never takes another seat.
 */
export async function claimParticipant(token: string, studentId: string, now = new Date()) {
  if (!token || token.length > 100) throw new RosterError("LINK_INVALID", "This link isn't valid.", 404);
  const hash = hashClaimToken(token);

  return prisma.$transaction(async (tx) => {
    const member = await tx.member.findUnique({
      where: { claimTokenHash: hash },
      select: {
        id: true, gymId: true, email: true, studentId: true, claimTokenExpiresAt: true, active: true, approved: true,
        clerkUserId: true, passwordHash: true, isOwner: true, isPlatformAdmin: true,
      },
    });
    if (!member) throw new RosterError("LINK_INVALID", "This link isn't valid. Ask your academy for a new one.", 404);
    // Serialize with other roster writes for this gym.
    await lockMemberCapacity(tx, member.gymId);

    if (member.studentId === studentId) {
      return { memberId: member.id, gymId: member.gymId, alreadyLinked: true };
    }
    if (member.studentId) throw new RosterError("ALREADY_CLAIMED", "This roster entry is already linked to another account.", 409);
    if (!member.claimTokenExpiresAt || member.claimTokenExpiresAt <= now) {
      throw new RosterError("LINK_EXPIRED", "This link has expired. Ask your academy for a new one.", 410);
    }
    if (!member.active || !member.approved) {
      throw new RosterError("LINK_INVALID", "This roster entry is no longer active. Ask your academy.", 409);
    }
    // Re-check at claim time what issuing checked: the row may have changed since.
    if (member.passwordHash || member.isPlatformAdmin || member.isOwner || hasOwnerMarker(member.clerkUserId) || (await isGymOwner(member, tx))) {
      throw new RosterError("LINK_INVALID", "This link can't be used. Ask your academy for a new one.", 409);
    }

    const here = await tx.member.findFirst({ where: { gymId: member.gymId, studentId }, select: { id: true } });
    if (here) {
      throw new RosterError("STUDENT_ALREADY_HERE", "Your account is already on this academy's roster. Ask your academy to merge the two entries.", 409);
    }
    // Pilot policy: one academy per student account (matches joinGymAsStudent).
    const elsewhere = await tx.member.findFirst({ where: { studentId, gymId: { not: member.gymId } }, select: { id: true } });
    if (elsewhere) {
      throw new RosterError("STUDENT_AT_OTHER_GYM", "Your account already belongs to another academy. Contact them to transfer.", 409);
    }

    const student = await tx.student.findUnique({ where: { id: studentId }, select: { email: true } });
    if (!student) throw new RosterError("LINK_INVALID", "Sign in again and retry.", 401);

    // Fill a missing email from the verified account, unless another roster
    // entry here already uses it.
    let email = member.email;
    if (!email && student.email) {
      const clash = await tx.member.findFirst({ where: { gymId: member.gymId, email: student.email.toLowerCase() }, select: { id: true } });
      if (!clash) email = student.email.toLowerCase();
    }

    await tx.member.update({
      where: { id: member.id },
      data: { studentId, email, claimTokenHash: null, claimTokenExpiresAt: null },
    });
    return { memberId: member.id, gymId: member.gymId, alreadyLinked: false };
  });
}
