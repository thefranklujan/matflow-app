"use client";

import { useEffect } from "react";
import { nativeDestination } from "@/lib/safe-next";

const STORAGE_KEY = "matflow_session_token";
const ENTRY_PATHS = ["/", "/sign-in", "/student/sign-up", "/sign-up", "/forgot-password"];

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    __matflowClearNativeAuth?: () => Promise<void>;
    __matflowStashNativeAuth?: () => Promise<void>;
  }
}

async function session(signal: AbortSignal) {
  const response = await fetch("/api/auth/session", { cache: "no-store", credentials: "include", signal });
  return response.ok ? response.json() : null;
}

/** Preserve sign-in across native app kills. Browsers use only the session cookie. */
export default function NativeSessionBridge() {
  useEffect(() => {
    if (!window.Capacitor?.isNativePlatform?.()) return;

    let active = true;
    let signingOut = false;
    let pending: AbortController | undefined;

    async function stash(signal: AbortSignal) {
      const { Preferences } = await import("@capacitor/preferences");
      const response = await fetch("/api/auth/token", { cache: "no-store", credentials: "include", signal });
      if (!response.ok) return;
      const { token } = await response.json();
      if (!signal.aborted && typeof token === "string" && token.length >= 10) {
        await Preferences.set({ key: STORAGE_KEY, value: token });
      }
    }

    async function sync() {
      if (!active || signingOut || pending) return;
      const controller = new AbortController();
      pending = controller;
      const { signal } = controller;
      try {
        const current = await session(signal);
        if (!current || signal.aborted) return;

        if (current.authenticated) {
          await stash(signal).catch(() => {});
          if (!signal.aborted && ENTRY_PATHS.includes(window.location.pathname)) {
            window.location.replace(nativeDestination(current.user?.userType, window.location));
          }
          return;
        }

        const { Preferences } = await import("@capacitor/preferences");
        const { value: token } = await Preferences.get({ key: STORAGE_KEY });
        if (!token || signal.aborted) return;
        const restored = await fetch("/api/auth/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          credentials: "include",
          signal,
        });
        if (signal.aborted) return;
        if (!restored.ok) {
          // A connection problem or rate limit should not sign out a valid student.
          if ([400, 401, 403].includes(restored.status)) {
            await Preferences.remove({ key: STORAGE_KEY });
          }
          return;
        }

        const fresh = await session(signal);
        if (!signal.aborted && fresh?.authenticated) {
          window.location.replace(nativeDestination(fresh.user?.userType, window.location));
        }
      } catch {
        // Native storage or network unavailable. Retry on the next foreground.
      } finally {
        if (pending === controller) pending = undefined;
      }
    }

    window.__matflowStashNativeAuth = async () => {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      signingOut = false;
      try {
        // An earlier account must not reappear if saving this one fails.
        const { Preferences } = await import("@capacitor/preferences");
        await Preferences.remove({ key: STORAGE_KEY });
        await stash(controller.signal);
      } finally {
        if (pending === controller) pending = undefined;
      }
    };

    window.__matflowClearNativeAuth = async () => {
      signingOut = true;
      pending?.abort();
      const { Preferences } = await import("@capacitor/preferences");
      await Preferences.remove({ key: STORAGE_KEY });
      try { window.plugins?.OneSignal?.logout(); } catch { /* Push may be unavailable. */ }
    };

    void sync();
    let removeListener: (() => Promise<void>) | undefined;
    void import("@capacitor/app").then(async ({ App }) => {
      const handle = await App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void sync();
      });
      if (active) removeListener = () => handle.remove();
      else await handle.remove();
    }).catch(() => {});

    return () => {
      active = false;
      pending?.abort();
      delete window.__matflowStashNativeAuth;
      delete window.__matflowClearNativeAuth;
      void removeListener?.();
    };
  }, []);

  return null;
}
