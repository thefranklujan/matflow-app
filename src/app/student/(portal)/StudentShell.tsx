"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Bell, BookOpen, ChartNoAxesColumn, Crosshair, Ellipsis, House } from "lucide-react";
import { useUnreadCounts } from "@/lib/useUnreadCounts";

const tabs = [
  { href: "/student", label: "Today", icon: House },
  { href: "/student/training", label: "Log", icon: BookOpen },
  { href: "/student/practice", label: "Practice", icon: Crosshair },
  { href: "/student/progress", label: "Progress", icon: ChartNoAxesColumn },
  { href: "/student/more", label: "More", icon: Ellipsis },
];
const belts: Record<string, string> = {
  white: "bg-white", blue: "bg-blue-500", purple: "bg-purple-500",
  brown: "bg-amber-700", black: "bg-zinc-950 border border-white/30",
};

type Props = {
  firstName: string; lastName: string;
  beltRank: string; stripes: number; avatarUrl: string | null;
  children: React.ReactNode;
};

export default function StudentShell({ firstName, lastName, beltRank, stripes, avatarUrl, children }: Props) {
  const pathname = usePathname();
  const count = useUnreadCounts().notifications || 0;
  const current = tabs.find(tab => tab.href === pathname)?.href ?? "/student/more";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#101112] text-zinc-100 pt-[env(safe-area-inset-top)]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 md:h-[76px] md:px-8">
          <Link href="/student" aria-label="MatFlow home" className="flex min-h-11 items-center">
            <Image priority src="/logo.svg" width={124} height={37} alt="MatFlow" className="w-28 mix-blend-screen md:w-32" />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/student/notifications" aria-label={count ? "Notifications, " + count + " unread" : "Notifications"}
              className="relative grid size-11 place-items-center rounded-full hover:bg-white/5">
              <Bell size={21} aria-hidden />
              {count > 0 && <span className="absolute top-1 right-1 rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{count > 99 ? "99+" : count}</span>}
            </Link>
            <Link href="/student/profile" aria-label="My profile" className="flex min-h-11 items-center gap-3 pl-1">
              <span className="hidden max-w-36 truncate font-medium sm:block">{firstName}</span>
              <span className="relative grid size-9 place-items-center rounded-full bg-zinc-800 text-sm font-bold uppercase ring-1 ring-white/15">
                {avatarUrl ? <Image unoptimized alt="" src={avatarUrl} width={36} height={36} className="size-9 rounded-full object-cover" /> : (firstName[0] ?? "") + (lastName[0] ?? "")}
                <span aria-hidden className={"absolute -bottom-0.5 flex h-1.5 w-8 items-center justify-end gap-px rounded-sm pr-1 " + (belts[beltRank] ?? belts.white)}>
                  {Array.from({ length: Math.max(0, Math.min(4, stripes)) }, (_, i) => <span key={i} className={"h-full w-0.5 " + (beltRank === "white" ? "bg-black" : "bg-white")} />)}
                </span>
              </span>
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col-reverse md:flex-row">
        <nav aria-label="Student" className="flex shrink-0 border-t border-white/10 pb-[env(safe-area-inset-bottom)] md:w-48 md:flex-col md:gap-2 md:border-t-0 md:pt-8 md:pl-6 lg:w-56">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = href === current;
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={"flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium md:min-h-12 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-4 md:text-base " +
                  (active ? "text-red-400 md:bg-red-500/10" : "text-zinc-400 hover:bg-white/5 hover:text-white")}>
                <Icon size={22} strokeWidth={active ? 2.4 : 1.8} aria-hidden />{label}
              </Link>
            );
          })}
        </nav>
        <div key={pathname} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-10 md:p-8 lg:pl-14">
          {children}
        </div>
      </div>
    </div>
  );
}
