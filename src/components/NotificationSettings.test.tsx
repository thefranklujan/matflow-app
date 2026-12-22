// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NotificationSettings from "./NotificationSettings";
import OneSignalInit from "./OneSignalInit";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  delete window.__matflowOneSignalReady;
});

it.each([true, false])("requests permission only on tap and respects the native response (%s)", async (accepted) => {
  const requestPermission = vi.fn().mockResolvedValue(accepted);
  const optIn = vi.fn();
  const optOut = vi.fn();
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ authenticated: false }) }));
  vi.stubGlobal("plugins", {
    OneSignal: {
      Notifications: {
        getPermissionAsync: async () => false,
        canRequestPermission: async () => true,
        requestPermission,
      },
      User: { pushSubscription: { getOptedInAsync: async () => false, optIn, optOut } },
    },
  });

  render(<><OneSignalInit /><NotificationSettings /></>);
  const enable = await screen.findByRole("button", { name: "Turn on" });
  await waitFor(() => expect(enable.hasAttribute("disabled")).toBe(false));
  expect(requestPermission).not.toHaveBeenCalled();
  fireEvent.click(enable);
  expect(requestPermission).toHaveBeenCalledWith(false);
  if (accepted) {
    fireEvent.click(await screen.findByRole("button", { name: "Turn off" }));
    expect(optIn).toHaveBeenCalledOnce();
    expect(optOut).toHaveBeenCalledOnce();
  } else {
    await screen.findByText(/allow matflow notifications/i);
    expect(optIn).not.toHaveBeenCalled();
    expect(enable.hasAttribute("disabled")).toBe(true);
  }
});

it("does not start a web subscription when permission is denied", async () => {
  const optIn = vi.fn();
  const notification = { permission: "default" };
  const requestPermission = vi.fn(async () => { notification.permission = "denied"; });
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("OneSignal", {
    Notifications: { requestPermission },
    User: { PushSubscription: { optedIn: false, optIn } },
  });
  render(<NotificationSettings />);
  const enable = await screen.findByRole("button", { name: "Turn on" });
  await waitFor(() => expect(enable.hasAttribute("disabled")).toBe(false));
  expect(requestPermission).not.toHaveBeenCalled();
  fireEvent.click(enable);
  await screen.findByText(/allow matflow notifications/i);
  expect(requestPermission).toHaveBeenCalledOnce();
  expect(optIn).not.toHaveBeenCalled();
});

it("does not initialize push or request permissions in the private beta", () => {
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "1");
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<><OneSignalInit /><NotificationSettings /></>);
  expect(screen.getByText(/notifications are off for this beta/i)).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(window.__matflowOneSignalReady).toBeUndefined();
});
