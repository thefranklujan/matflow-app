import { describe, expect, it } from "vitest";
import { nativeDestination, safeNextPath, studentAuthHref } from "./safe-next";

describe("student auth destinations", () => {
  it.each(["/claim/abcDEF_1234-567", "/join/my-academy"])("retains %s across authentication and native restore", (path) => {
    expect(safeNextPath(path)).toBe(path);
    for (const page of ["/", "/sign-in", "/student/sign-up"] as const) {
      const href = studentAuthHref(page, path);
      expect(href).toBe(`${page}?next=${encodeURIComponent(path)}`);
      const location = new URL(href, "https://app.example.com");
      expect(nativeDestination("student", location)).toBe(path);
      expect(nativeDestination("member", location)).toBe("/native-web-only");
    }
    expect(nativeDestination("student", { pathname: path, search: "" })).toBe(path);
  });

  it.each([
    "/app", "/claim/short", "/join/..", "/join/my-gym?next=bad",
    "//example.com", "https://example.com/join/my-gym", "/join/a%2fb", "/join/bjj#fragment",
  ])("drops unrelated or malformed destinations such as %s", (path) => {
    expect(safeNextPath(path)).toBeNull();
    expect(studentAuthHref("/sign-in", path)).toBe("/sign-in");
    expect(nativeDestination("student", { pathname: "/", search: `?next=${encodeURIComponent(path)}` })).toBe("/student");
  });

  it("drops repeated next parameters on server and native", () => {
    expect(safeNextPath(["/join/gym", "/join/gym"])).toBeNull();
    expect(nativeDestination("student", { pathname: "/", search: "?next=/join/gym&next=/join/gym" })).toBe("/student");
  });
});
