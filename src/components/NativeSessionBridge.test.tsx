// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import NativeSessionBridge, { nativeSessionKey } from "./NativeSessionBridge";

const prefs = vi.hoisted(() => ({
  get: vi.fn(async () => ({ value: "stored-session" })),
  set: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@capacitor/preferences", () => ({ Preferences: prefs }));
vi.mock("@capacitor/app", () => ({ App: { addListener: async () => ({ remove: vi.fn() }) } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("does not request or store native credentials in a browser", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<NativeSessionBridge />);
  expect(window.__matflowStashNativeAuth).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  expect(prefs.get).not.toHaveBeenCalled();
});

it.each([401, 429, 503])("keeps stored credentials only for retryable restore responses (%s)", async (status) => {
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  const fetch = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: false }) })
    .mockResolvedValueOnce({ ok: false, status });
  vi.stubGlobal("fetch", fetch);
  render(<NativeSessionBridge />);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(fetch).toHaveBeenLastCalledWith("/api/auth/restore", expect.objectContaining({
    method: "POST", body: JSON.stringify({ token: "stored-session" }),
  }));
  expect(prefs.get).toHaveBeenCalledWith({ key: nativeSessionKey(window.location.origin) });
  expect(prefs.remove).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
});

it("cannot re-save an old session if sign-out starts during a token request", async () => {
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  const logout = vi.fn();
  vi.stubGlobal("plugins", { OneSignal: { logout } });
  let finish!: (value: { token: string }) => void;
  const token = new Promise((resolve) => { finish = resolve; });
  const readToken = vi.fn(() => token);
  const fetch = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
    .mockResolvedValueOnce({ ok: true, json: readToken });
  vi.stubGlobal("fetch", fetch);
  render(<NativeSessionBridge />);
  await waitFor(() => expect(readToken).toHaveBeenCalledOnce());
  await window.__matflowClearNativeAuth?.();
  finish({ token: "stale-session" });
  await token;
  expect(prefs.set).not.toHaveBeenCalled();
  expect(prefs.remove).toHaveBeenCalledOnce();
  expect(logout).toHaveBeenCalledOnce();
});

it("isolates beta credentials and keeps the existing App Store login", async () => {
  expect(nativeSessionKey("https://app.mymatflow.com")).toBe("matflow_session_token");
  expect(nativeSessionKey("https://beta.example.com")).not.toBe("matflow_session_token");
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "1");
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
  const logout = vi.fn();
  vi.stubGlobal("plugins", { OneSignal: { logout } });
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: false }) })
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "beta-only-token" }) }));
  render(<NativeSessionBridge />);
  await waitFor(() => expect(prefs.get).toHaveBeenCalledTimes(1));
  const key = nativeSessionKey(window.location.origin);
  expect(key).not.toBe("matflow_session_token");
  await window.__matflowStashNativeAuth?.();
  expect(prefs.set).toHaveBeenCalledWith({ key, value: "beta-only-token" });
  await window.__matflowClearNativeAuth?.();
  expect(prefs.remove.mock.calls).toEqual([[{ key }], [{ key }]]);
  expect(logout).not.toHaveBeenCalled();
});
