import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "./middleware";

describe("student registration in the native shell", async () => {
  const origin = "https://app.example.com";
  it.each([
    ["/sign-up", "/student/sign-up"],
    ["/sign-up/owner?plan=basic", "/student/sign-up"],
    ["/sign-up?join=first-gym", "/student/sign-up?next=%2Fjoin%2Ffirst-gym"],
    ["/sign-up?next=/claim/ABCDEFGHIJKL", "/student/sign-up?next=%2Fclaim%2FABCDEFGHIJKL"],
    ["/sign-up?join=first-gym&join=second-gym", "/student/sign-up"],
    ["/sign-up?join=../owner", "/student/sign-up"],
    ["/sign-up?next=//example.com", "/student/sign-up"],
  ])("sends %s to %s", async (path, target) => {
    for (const headers of [{ "User-Agent": "MatFlowNative" }, { Cookie: "matflow-native=1" }] as HeadersInit[]) {
      const response = await middleware(new NextRequest(origin + path, { headers }));
      expect(response.headers.get("location")).toBe(origin + target);
    }
  });

  it("keeps owner registration on web and student registration open in the app", async () => {
    const web = new NextRequest(origin + "/sign-up");
    const app = new NextRequest(origin + "/student/sign-up", { headers: { "User-Agent": "MatFlowNative" } });
    for (const request of [web, app]) {
      expect((await middleware(request)).headers.get("x-middleware-next")).toBe("1");
    }
  });
});

it("serves the public app manifest before sign-in without opening other JSON paths", async () => {
  const origin = "https://app.example.com";
  const request = (path: string) => middleware(new NextRequest(origin + path, {
    headers: { "User-Agent": "MatFlowNative" },
  }));
  expect((await request("/manifest.json")).headers.get("x-middleware-next")).toBe("1");
  expect((await request("/student/private.json")).headers.get("location")).toBe(origin + "/sign-in");
});
