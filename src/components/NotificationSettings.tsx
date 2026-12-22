"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Check, X, Loader2 } from "lucide-react";
import { toast } from "sonner";

type PermissionState = "checking" | "granted" | "denied" | "default" | "unsupported";

interface OneSignalHandle {
  Notifications: {
    permission: boolean;
    permissionNative?: NotificationPermission;
    requestPermission: () => Promise<void>;
  };
  User: {
    PushSubscription: {
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
      optedIn: boolean;
    };
  };
}

declare global {
  interface Window {
    OneSignal?: OneSignalHandle;
  }
}

async function waitForOneSignal(timeoutMs = 4000): Promise<OneSignalHandle | null> {
  const started = Date.now();
  return new Promise((resolve) => {
    const poll = () => {
      if (window.OneSignal) return resolve(window.OneSignal);
      if (Date.now() - started > timeoutMs) return resolve(null);
      setTimeout(poll, 100);
    };
    poll();
  });
}

// Reject the wrapped promise after `ms` so iOS/APNs hiccups don't hang the UI.
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

/**
 * Notification preferences surface. Shows push permission state, a master
 * enable/disable toggle, a test-notification button, and the list of
 * categories MatFlow will send. Category-level opt-outs are planned but
 * require a schema column (see TODO) — for now the master toggle is it.
 */
export default function NotificationSettings() {
  const [permission, setPermission] = useState<PermissionState>("checking");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_MATFLOW_BETA === "1") return;
    let active = true;

    async function refresh() {
      if (window.Capacitor?.isNativePlatform?.()) {
        const os = window.plugins?.OneSignal;
        if (!os) {
          setPermission("unsupported");
          return;
        }
        const [granted, canRequest, optedIn] = await withTimeout(Promise.all([
          os.Notifications.getPermissionAsync(),
          os.Notifications.canRequestPermission(),
          os.User.pushSubscription.getOptedInAsync(),
        ]), 4000, "Permission check");
        if (active) {
          setPermission(granted ? "granted" : canRequest ? "default" : "denied");
          setSubscribed(granted && optedIn);
        }
        return;
      }

      if (!("Notification" in window)) {
        setPermission("unsupported");
        return;
      }
      const os = await waitForOneSignal();
      if (active) {
        setPermission(os ? Notification.permission : "unsupported");
        setSubscribed(Notification.permission === "granted" && !!os?.User.PushSubscription.optedIn);
      }
    }

    function checkPermission() {
      if (document.hidden) return;
      void refresh().catch(() => {
        if (active) setPermission("unsupported");
      });
    }
    checkPermission();
    document.addEventListener("visibilitychange", checkPermission);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", checkPermission);
    };
  }, []);

  async function enable() {
    setBusy(true);
    try {
      if (window.Capacitor?.isNativePlatform?.()) {
        const os = window.plugins?.OneSignal;
        if (!os) throw new Error("Notifications are unavailable on this device.");
        if (permission !== "granted" && !(await os.Notifications.requestPermission(false))) {
          setPermission("denied");
          return;
        }
        os.User.pushSubscription.optIn();
      } else {
        const os = await waitForOneSignal();
        if (!os) throw new Error("Notifications are unavailable on this device.");
        if (permission !== "granted") {
          await os.Notifications.requestPermission();
          if (Notification.permission !== "granted") {
            setPermission(Notification.permission);
            return;
          }
        }
        await withTimeout(os.User.PushSubscription.optIn(), 10_000, "Subscribing");
      }
      setSubscribed(true);
      setPermission("granted");
      toast.success("Notifications enabled");
    } catch {
      toast.error("Could not enable notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      if (window.Capacitor?.isNativePlatform?.()) {
        const os = window.plugins?.OneSignal;
        if (!os) throw new Error("Notifications are unavailable on this device.");
        os.User.pushSubscription.optOut();
      } else {
        const os = await waitForOneSignal();
        if (!os) throw new Error("Notifications are unavailable on this device.");
        await withTimeout(os.User.PushSubscription.optOut(), 10_000, "Unsubscribing");
      }
      setSubscribed(false);
      toast("Notifications disabled");
    } catch {
      toast.error("Could not disable notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    try {
      const res = await fetch("/api/notifications/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Test failed");
      toast.success("Test push sent", {
        description: "Check your device in a few seconds.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTesting(false);
    }
  }

  if (process.env.NEXT_PUBLIC_MATFLOW_BETA === "1") {
    return <p className="text-sm text-gray-400">Push notifications are off for this beta.</p>;
  }

  const canEnable = permission === "default" || permission === "granted";

  return (
    <div className="space-y-4">
      <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${
                subscribed ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5 text-gray-400"
              }`}
            >
              {subscribed ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </div>
            <div>
              <p className="text-white font-semibold">Push notifications</p>
              <p className="text-gray-400 text-sm">
                {permission === "checking" && "Checking notification settings…"}
                {permission === "unsupported" && "Push notifications are unavailable on this device."}
                {permission === "denied" &&
                  "Allow MatFlow notifications in your device or browser settings to turn them on."}
                {permission === "default" &&
                  "Allow notifications to get pinged for announcements, belt promotions, and class reminders."}
                {permission === "granted" && subscribed && "You'll get pinged on this device."}
                {permission === "granted" && !subscribed && "Permission granted, but you're opted out."}
              </p>
            </div>
          </div>
          <div className="shrink-0">
            {subscribed ? (
              <button
                onClick={disable}
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-white/5 text-gray-300 text-sm font-medium hover:bg-white/10 transition disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Turn off"}
              </button>
            ) : (
              <button
                onClick={enable}
                disabled={busy || !canEnable}
                className="px-4 py-2 rounded-lg bg-[#c4b5a0] text-black text-sm font-bold hover:bg-[#b5a591] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Turn on"}
              </button>
            )}
          </div>
        </div>

        {subscribed && (
          <div className="mt-4 pt-4 border-t border-white/5">
            <button
              onClick={test}
              disabled={testing}
              className="text-sm text-[#c4b5a0] hover:text-[#b5a591] font-medium disabled:opacity-50"
            >
              {testing ? "Sending..." : "Send me a test notification"}
            </button>
          </div>
        )}
      </div>

      <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-5">
        <p className="text-white font-semibold mb-3">What you&apos;ll get pinged about</p>
        <ul className="space-y-2 text-sm">
          {[
            { on: true, label: "Announcements from your gym" },
            { on: true, label: "Join request status (submitted, approved, rejected)" },
            { on: true, label: "Belt promotions" },
            { on: true, label: "New waivers requiring signature" },
            { on: false, label: "Class reminders (coming soon)" },
            { on: false, label: "Community replies (coming soon)" },
          ].map((row) => (
            <li key={row.label} className="flex items-center gap-2">
              {row.on ? (
                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <X className="h-4 w-4 text-gray-400 shrink-0" />
              )}
              <span className={row.on ? "text-gray-300" : "text-gray-400"}>{row.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
