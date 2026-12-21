import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, Target } from "lucide-react";
import { MATFLOW } from "@/lib/constants";
import { getSession } from "@/lib/local-auth";
import { isNativeRequest } from "@/lib/native";
import { safeNextPath, studentAuthHref } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default async function HomePage({ searchParams }: Props) {
  const [isNative, session, params] = await Promise.all([isNativeRequest(), getSession(), searchParams]);
  const next = safeNextPath(params.next);
  if (session) {
    if (session.userType === "student") redirect(next ?? "/student");
    redirect(isNative ? "/native-web-only" : "/app");
  }

  return (
    <div className="bg-[#101112] text-white">
      <div className="mx-auto flex min-h-svh max-w-lg flex-col px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] md:max-w-6xl md:px-10 md:py-9">
        <header className="flex items-center justify-between">
          <Image
            src="/logo.svg"
            alt={MATFLOW.name}
            width={150}
            height={45}
            className="-ml-1 w-32 mix-blend-screen md:w-40"
            priority
          />
          <Link
            href={studentAuthHref("/sign-in", next)}
            className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold transition hover:border-white/50 hover:bg-white/5"
          >
            Sign in
          </Link>
        </header>

        <div className="my-auto grid items-center gap-8 py-9 md:grid-cols-[1.15fr_1fr] md:gap-10 md:py-16 lg:gap-20">
          <div>
            <h1 className="text-[clamp(2.35rem,10.8vw,3.3rem)] leading-[1.02] font-bold tracking-[-0.055em] text-balance md:text-[clamp(3rem,5.9vw,4.75rem)]">
              Remember what to drill next.
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-zinc-300 md:text-lg">
              Log your jiu-jitsu sessions, save what worked, and pick a focus for your next roll.
            </p>
            <div className="mt-7 flex flex-col items-center gap-3 md:mt-9 lg:flex-row lg:gap-5">
              <Link
                href={studentAuthHref("/student/sign-up", next)}
                className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[#dc2626] px-8 font-bold text-white transition hover:bg-red-700 active:bg-red-800 lg:w-fit"
              >
                Start free <ArrowRight aria-hidden className="size-5" />
              </Link>
              <p className="text-sm text-zinc-400">No academy required.</p>
            </div>
          </div>

          <figure className="overflow-hidden rounded-2xl border border-white/10 bg-[#1b1c1e] shadow-xl shadow-black/15">
            {/* A white belt and two rank stripes mark the sample journal entry. */}
            <div aria-hidden className="flex h-3 items-stretch justify-end bg-zinc-200 pr-4 md:h-4">
              <div className="flex w-20 gap-1.5 bg-zinc-950 px-3">
                <span className="w-1 bg-white" />
                <span className="w-1 bg-white" />
              </div>
            </div>
            <div className="p-5 sm:p-7 lg:p-9">
              <figcaption className="flex items-center justify-between gap-3 text-xs text-zinc-400 sm:text-sm">
                <span>Sample entry</span>
                <span>Open mat · 60 min</span>
              </figcaption>
              <p className="mt-4 text-xl font-semibold tracking-tight sm:mt-6 sm:text-2xl">Side control escapes</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300 sm:text-base">
                I got my guard back when I framed against the hip before moving away.
              </p>
              <div className="mt-5 border-t border-white/10 pt-5 sm:mt-7 sm:pt-7">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <Target aria-hidden className="size-4" /> Next drill
                </p>
                <p className="mt-2 text-base font-medium leading-snug sm:text-lg">
                  Start under side control. Get my knee inside five times on each side.
                </p>
              </div>
            </div>
          </figure>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-2 text-sm text-zinc-400">
          <div className="flex gap-5">
            <Link href="/privacy" className="py-3 hover:text-white">Privacy</Link>
            <Link href="/support" className="py-3 hover:text-white">Support</Link>
          </div>
          {!isNative && (
            <Link href="/sign-up" className="flex items-center gap-1 py-3 hover:text-white">
              For academy owners <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          )}
        </footer>
      </div>
    </div>
  );
}
