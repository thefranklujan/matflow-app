import { afterEach, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { GET } from "./route";

vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: vi.fn() } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function preview() {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("NEXT_PUBLIC_MATFLOW_BETA", "1");
  vi.stubEnv("JWT_SECRET", "local-test");
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/matflow_test");
  for (const key of ["STRIPE_SECRET_KEY", "RESEND_API_KEY", "ONESIGNAL_REST_API_KEY"]) vi.stubEnv(key, "");
}

it("never queries a production deployment", async () => {
  preview();
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await GET()).status).toBe(404);
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});

it.each(["STRIPE_SECRET_KEY", "RESEND_API_KEY", "ONESIGNAL_REST_API_KEY"])("stops the beta with %s", async key => {
  preview();
  vi.stubEnv(key, "configured");
  expect((await GET()).status).toBe(503);
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});

it("requires a reachable schema and returns no records or error detail", async () => {
  preview();
  vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(new Error("database unavailable")).mockResolvedValueOnce([]);
  const unavailable = await GET();
  expect(unavailable.status).toBe(503);
  expect(await unavailable.text()).toBe("");
  const ok = await GET();
  expect(ok.status).toBe(204);
  expect(ok.headers.get("cache-control")).toBe("no-store");
});
