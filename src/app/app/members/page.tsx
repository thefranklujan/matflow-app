import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ShareLinkCard } from "@/components/ShareLinkCard";
import { BELT_RANKS } from "@/lib/constants";
import { findGymOwnerId } from "@/lib/gym-owner";
import AddStudentForm from "./AddStudentForm";
import RosterView, { type RosterRow } from "./RosterView";

export const dynamic = "force-dynamic";

const PLATFORM_ADMIN_EMAILS = (process.env.PLATFORM_ADMIN_EMAILS || "matflow@craftedsystems.io,franklujan@gmail.com")
  .split(",").map(e => e.trim().toLowerCase());

function beltLabel(value: string) {
  return BELT_RANKS.find((b) => b.value === value)?.label ?? value;
}

export default async function AdminMembersPage() {
  const { gymId } = await requireAdmin();
  const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { slug: true } });
  const allMembers = await prisma.member.findMany({
    where: { gymId },
    orderBy: [{ active: "desc" }, { firstName: "asc" }, { lastName: "asc" }],
    select: {
      id: true, firstName: true, lastName: true, email: true, beltRank: true, stripes: true,
      approved: true, active: true, isAmbassador: true, isPlatformAdmin: true, studentId: true, passwordHash: true,
    },
  });
  const ownerId = await findGymOwnerId(gymId);

  // Platform staff are hidden from academy rosters.
  const rows: RosterRow[] = allMembers
    .filter((m) => !m.isPlatformAdmin && !PLATFORM_ADMIN_EMAILS.includes((m.email ?? "").trim().toLowerCase()))
    .map((m) => ({
      id: m.id,
      firstName: m.firstName,
      lastName: m.lastName,
      email: m.email,
      beltRank: m.beltRank,
      beltLabel: beltLabel(m.beltRank),
      stripes: m.stripes,
      approved: m.approved,
      active: m.active,
      isAmbassador: m.isAmbassador,
      isOwner: m.id === ownerId,
      hasApp: !!m.studentId || !!m.passwordHash,
    }));
  const activeCount = rows.filter((r) => r.active && r.approved).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Roster</h1>
        <p className="text-sm text-gray-400">{activeCount} active</p>
      </div>

      <AddStudentForm />

      <RosterView rows={rows} />

      {gym?.slug && <ShareLinkCard slug={gym.slug} />}
    </div>
  );
}
