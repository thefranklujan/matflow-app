"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { MIN_PASSWORD } from "@/lib/owner-registration";
import { studentAuthHref } from "@/lib/safe-next";

const inputStyle = "mt-1.5 w-full rounded-xl border border-white/20 bg-[#191a1c] px-3.5 py-3 text-base text-white placeholder:text-zinc-400 focus:border-white focus:outline-2 focus:outline-offset-2 focus:outline-red-400";
const labelStyle = "block text-sm font-medium text-zinc-200";

type Props = {
  mode: "sign-up" | "sign-in";
  next: string | null;
  native?: boolean;
};

export default function AuthForm({ mode, next, native }: Props) {
  const signup = mode === "sign-up";
  const prefix = signup ? "student" : "signin";
  const errorId = signup ? "student-signup-error" : "signin-error";
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const fields = new FormData(e.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = fields.get("password");
    const firstName = String(fields.get("given-name") ?? "").trim();
    const lastName = String(fields.get("family-name") ?? "").trim();
    if (signup && (!firstName || !lastName)) {
      setError("Enter your first and last name.");
      return;
    }
    setError("");
    setLoading(true);

    try {
      const res = await fetch(signup ? "/api/auth/student-signup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signup ? { firstName, lastName, email, password } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (signup ? "Could not create your account." : "Could not sign in."));
        setLoading(false);
        return;
      }

      // A fresh document rechecks the session on a previously visited invite
      // and links push notifications to the newly authenticated account.
      await window.__matflowStashNativeAuth?.().catch(() => {});
      const isNative = native || window.Capacitor?.isNativePlatform?.();
      if (signup || data.isStudent) window.location.replace(next ?? "/student");
      else window.location.replace(isNative ? "/native-web-only" : "/app");
    } catch {
      setError("Could not reach MatFlow. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-[#101112] px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-white">
      <div className="w-full max-w-sm">
        <Link href={studentAuthHref("/", next)} className="-ml-1 inline-block">
          <Image src="/logo.svg" alt="MatFlow" width={144} height={43} priority className="mix-blend-screen" />
        </Link>
        <h1 className="mt-7 text-3xl font-bold tracking-tight">
          {signup ? "Create your free account" : "Welcome back"}
        </h1>
        {next ? (
          <p className="mt-2 text-sm leading-relaxed text-emerald-300">
            {signup ? "Create an account" : "Sign in"} to continue with your academy invitation.
          </p>
        ) : signup && (
          <p className="mt-2 text-zinc-300">Start your training log. You can add an academy later.</p>
        )}

        {/* A tap before hydration must never put a password in the URL. */}
        <form method="post" onSubmit={handleSubmit} className="mt-7 space-y-5">
          {error && (
            <div id={errorId} role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}
          {signup && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="student-first-name" className={labelStyle}>First name</label>
                <input
                  id="student-first-name"
                  name="given-name"
                  type="text"
                  autoComplete="given-name"
                  className={inputStyle}
                  required
                />
              </div>
              <div>
                <label htmlFor="student-last-name" className={labelStyle}>Last name</label>
                <input
                  id="student-last-name"
                  name="family-name"
                  type="text"
                  autoComplete="family-name"
                  className={inputStyle}
                  required
                />
              </div>
            </div>
          )}
          <div>
            <label htmlFor={`${prefix}-email`} className={labelStyle}>Email</label>
            <input
              id={`${prefix}-email`}
              name="email"
              autoComplete={signup ? "email" : "username"}
              inputMode="email"
              type="email"
              aria-describedby={error ? errorId : undefined}
              className={inputStyle}
              placeholder="you@example.com"
              required
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-password`} className={labelStyle}>Password</label>
            <input
              id={`${prefix}-password`}
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              type="password"
              aria-describedby={error ? errorId : signup ? "password-hint" : undefined}
              className={inputStyle}
              minLength={signup ? MIN_PASSWORD : undefined}
              required
            />
            {signup ? (
              <p id="password-hint" className="mt-2 text-sm text-zinc-400">Use at least {MIN_PASSWORD} characters.</p>
            ) : (
              <Link href="/forgot-password" className="mt-2 inline-block py-1 text-sm text-zinc-300 hover:underline">Forgot password?</Link>
            )}
          </div>
          <button
            type="submit"
            disabled={!ready || loading}
            className="min-h-14 w-full rounded-xl bg-[#dc2626] px-4 font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {signup
              ? (loading ? "Creating account…" : "Create free account")
              : (loading ? "Signing in…" : "Sign in")}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-zinc-400">
          {signup ? "Already have an account?" : "New to MatFlow?"}{" "}
          <Link href={studentAuthHref(signup ? "/sign-in" : "/student/sign-up", next)} className="inline-block py-2 font-semibold text-white underline underline-offset-4">
            {signup ? "Sign in" : "Start free"}
          </Link>
        </p>
      </div>
    </div>
  );
}
