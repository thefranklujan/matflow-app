import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEVICE_COOKIE, INVITE_PATH, TESTFLIGHT_HOST } from "@/lib/testflight";
import { middleware } from "@/middleware";
import { GET, POST } from "./route";

vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: vi.fn() } }));
const origin = "https://" + TESTFLIGHT_HOST;
const invite = "ABCD-EFGH-IJKL-MNOP-QRST";
const request = (path: string, cookie = "", method = "GET") =>
  new NextRequest(origin + path, { method, headers: { cookie, host: TESTFLIGHT_HOST } });
function claim(from = origin) {
  return POST(new NextRequest(origin + INVITE_PATH, {
    method: "POST",
    headers: { host: TESTFLIGHT_HOST, origin: from },
    body: new URLSearchParams({ invite }),
  }));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("MATFLOW_BETA_KEY", "only-for-tests-not-a-real-private-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("serves only the invitation and health check on first launch", async () => {
  expect((await middleware(request("/"))).headers.get("location")).toBe(origin + INVITE_PATH);
  expect((await middleware(request("/student/sign-up"))).status).toBe(307);
  expect((await middleware(request("/api/auth/session"))).status).toBe(401);
  expect((await middleware(request("/api/auth/student-signup", "", "POST"))).status).toBe(401);
  expect((await middleware(request("/student", "", "POST"))).status).toBe(401);
  expect((await middleware(request(INVITE_PATH))).status).toBe(200);
  expect((await middleware(request("/api/auth/beta-ready"))).status).toBe(200);
  expect(await GET().text()).toContain("Invite code");
});

it("keeps the beta closed when misconfigured and never issues passes on production", async () => {
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "");
  expect((await middleware(request("/"))).status).toBe(503);
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  expect(GET().status).toBe(404);
  expect((await claim()).status).toBe(404);
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});

it("exchanges a valid invite for a host-only pass and rejects reuse", async () => {
  vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ expires_at: new Date(Date.now() + 60000) }])
    .mockResolvedValueOnce([]);
  const result = await claim();
  expect(result.status).toBe(303);
  expect(result.headers.get("location")).toBe("/");
  const cookie = result.cookies.get(DEVICE_COOKIE)!;
  expect(cookie).toMatchObject({ secure: true, httpOnly: true, path: "/", sameSite: "lax" });
  expect(cookie.domain).toBeUndefined();
  expect(cookie.value).not.toContain(invite);
  const saved = DEVICE_COOKIE + "=" + cookie.value;
  expect((await middleware(request("/student/sign-up", saved))).status).toBe(200);
  expect((await middleware(request("/api/auth/session", saved))).status).toBe(200);
  expect((await claim()).status).toBe(403);
  vi.stubEnv("MATFLOW_BETA_KEY", "different-test-only-key-for-revocation");
  expect((await middleware(request("/api/auth/session", saved))).status).toBe(401);
});

it("does not redeem a code posted from another origin", async () => {
  expect((await claim("https://example.test")).status).toBe(403);
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});
