import Link from "next/link";
import { getSession } from "@/lib/local-auth";
import { prisma } from "@/lib/prisma";
import { VALID_MEMBERSHIP } from "@/lib/student-membership";
import SignOutButton from "@/app/native-web-only/SignOutButton";
import { Bell, Building2, CalendarDays, ChevronRight, CircleHelp, FileSignature, Inbox,
  Megaphone, Search, ShieldCheck, Timer, Trophy, UserRound, Users } from "lucide-react";
import ShareMatFlow from "@/components/student/ShareMatFlow";

const groups = [
  { title: "My training", items: [
    { icon: CalendarDays, label: "Training schedule", href: "/student/schedule" },
    { icon: Timer, label: "BJJ clock", href: "/student/clock" },
    { icon: UserRound, label: "Profile & privacy", href: "/student/profile" },
    { icon: Bell, label: "Notifications", href: "/student/notifications" },
  ] },
  { title: "Academies", items: [
    { icon: Building2, label: "My academy", href: "/student/academy" },
    { icon: Search, label: "Find gyms", href: "/student/gyms" },
    { icon: Inbox, label: "My requests", href: "/student/requests" },
    { icon: FileSignature, label: "Waiver", href: "/student/waiver" },
    { icon: Users, label: "Community", href: "/student/community" },
    { icon: Trophy, label: "Leaderboard", href: "/student/leaderboard" },
    { icon: Megaphone, label: "Nominate a gym", href: "/student/nominate" },
  ] },
  { title: "Help", items: [
    { icon: CircleHelp, label: "Support", href: "/support" },
    { icon: ShieldCheck, label: "Privacy policy", href: "/privacy" },
  ] },
];

export default async function MorePage() {
  const session = await getSession();
  const linked = session?.studentId && !session.impersonatorId && await prisma.member.findFirst({
    where: { studentId: session.studentId, ...VALID_MEMBERSHIP },
    select: { id: true },
  });
  const memberLinks = ["/student/academy", "/student/waiver", "/student/leaderboard"];

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-white">More</h1>
      {groups.map(({ title, items }) => (
        <section key={title} className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">{title}</h2>
          <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
            {items.filter(item => linked || !memberLinks.includes(item.href)).map(({ icon: Icon, label, href }) => (
              <Link key={href} href={href} className="flex min-h-12 items-center gap-3 px-4 font-medium hover:bg-white/5">
                <Icon size={18} className="text-zinc-400" aria-hidden /> {label}
                <ChevronRight size={17} className="ml-auto text-zinc-400" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ShareMatFlow />
        <div className="min-w-28"><SignOutButton /></div>
      </div>
    </div>
  );
}
