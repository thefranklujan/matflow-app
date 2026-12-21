"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { dayLabel } from "@/lib/student-calendar";
import { useToday } from "@/components/student/useToday";

type Plan = { day: string; morning: boolean; noon: boolean; afternoon: boolean };

export default function NextPlan({ plans }: { plans: Plan[] }) {
  const today = useToday();
  const next = today && plans.find(p => p.day >= today && (p.morning || p.noon || p.afternoon));
  const slots = next && [next.morning && "Morning", next.noon && "Noon", next.afternoon && "Afternoon"].filter(Boolean).join(", ");
  return (
    <Link href="/student/schedule" className="flex min-h-24 items-center gap-4 rounded-2xl border border-white/10 bg-[#191a1d] p-5 hover:border-white/20">
      <CalendarDays size={23} aria-hidden className="shrink-0 text-zinc-300" />
      <div className="flex-1">
        <p className="font-semibold text-white">{next ? "Next planned session" : "Plan your week"}</p>
        <p className="mt-1 text-sm text-zinc-400">{next ? dayLabel(next.day) + " · " + slots : "Choose your training days"}</p>
      </div>
      <ChevronRight size={18} className="text-zinc-400" aria-hidden />
    </Link>
  );
}
