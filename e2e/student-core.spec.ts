import { test, expect, storageStatePath, watchPage, expectCleanPage, expectNoHorizontalOverflow } from "./helpers/test";

/** Student portal coverage (member-linked student unless stated). */

const STUDENT_PAGES = [
  "", "schedule", "training", "practice", "progress", "more", "gyms", "requests", "notifications",
  "profile", "community", "leaderboard", "clock", "academy",
];

test.describe("student pages (member-linked student)", () => {
  test.use({ storageState: storageStatePath("student-member") });

  for (const slug of STUDENT_PAGES) {
    test(`/student/${slug || "(dashboard)"} renders cleanly`, async ({ page }) => {
      const health = watchPage(page);
      await page.goto(`/student/${slug}`);
      await expect(page.getByRole("heading").first()).toBeVisible();
      const textLength = await page.evaluate(() => document.body.innerText.trim().length);
      expect(textLength, "page is not blank").toBeGreaterThan(30);
      await expectNoHorizontalOverflow(page);
      expectCleanPage(health);
    });
  }

  test("dashboard shows the academy membership context", async ({ page }) => {
    await page.goto("/student");
    await expect(page.getByText(/E2E Basic BJJ/i).filter({ visible: true }).first()).toBeVisible();
  });

  test("gym discovery lists approved fixture academies", async ({ page }) => {
    await page.goto("/student/gyms");
    await expect(page.getByText(/E2E (Pro|Basic|Trial) BJJ/i).filter({ visible: true }).first()).toBeVisible();
  });

  test("owner surfaces are not reachable from a student session", async ({ page }) => {
    await page.goto("/app/members");
    await expect(page).toHaveURL(/\/student/);
  });
});

test.describe("independent student", () => {
  test.use({ storageState: storageStatePath("student-solo") });

  test("dashboard renders without any academy membership", async ({ page }) => {
    const health = watchPage(page);
    await page.goto("/student");
    await expect(page.getByRole("heading").first()).toBeVisible();
    expectCleanPage(health);
  });

  test("join-request workflow: pending request is visible", async ({ page }) => {
    await page.goto("/student/requests");
    await expect(page.getByText(/E2E Pro BJJ/i).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(/pending/i).filter({ visible: true }).first()).toBeVisible();
  });

  test("cannot read another student's training data", async ({ page }) => {
    // The member-linked student has training sessions; the solo student's log
    // must not contain them.
    await page.goto("/student/training");
    const body = await page.evaluate(() => document.body.innerText);
    expect(body).not.toMatch(/Sam Member/);
  });

  test("proximity eligibility is denied without an active membership", async ({ page }) => {
    const res = await page.request.get("/api/student/proximity-ping");
    const body = await res.json();
    expect(body.eligible).toBeFalsy();
  });
});

test.describe("cross-tenant isolation (student-member of Basic gym)", () => {
  test.use({ storageState: storageStatePath("student-member") });

  test("student cannot check in against another gym's class", async ({ page }) => {
    test.skip(test.info().project.name === "mobile", "single-shot journey; runs on desktop");
    // Proximity endpoint only ever issues tokens for the OWN membership's gym;
    // a schedule id from another gym must 404 at check-in.
    const fs = await import("fs");
    const path = await import("path");
    const ids = JSON.parse(fs.readFileSync(path.join(__dirname, ".auth", "fixture-ids.json"), "utf8"));
    const ping = await page.request.post("/api/student/proximity-ping", {
      data: { lat: 29.7604, lng: -95.3698, accuracy: 10 },
    });
    const decision = await ping.json();
    expect(decision.result).toBe("inside_with_classes");
    // A REAL schedule that belongs to the PRO gym must be rejected.
    const res = await page.request.post("/api/student/attendance/check-in", {
      data: { arrivalToken: decision.arrivalToken, classScheduleId: ids.proOpenClassId },
    });
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body.result).toBe("class_not_found");
  });
});

// Each device gets its own throwaway account. No academy or membership is seeded for it.
test("a new student can set a focus, log twice, undo one entry and keep their history", async ({ page }, info) => {
  const health = watchPage(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Start free" }).click();
  await page.locator("#student-first-name").fill("Riley");
  await page.locator("#student-last-name").fill("Lee");
  await page.locator("#student-email").fill("free-" + info.project.name + "-" + Date.now() + "@e2e.matflow.test");
  await page.locator("#student-password").fill("E2e!Practice-Only");
  await page.getByRole("button", { name: "Create free account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Riley." })).toBeVisible();
  await expect(page.getByText("Log my last class")).toBeVisible();
  await expect(page.getByText("Find gyms")).toHaveCount(0);
  await page.getByText("Pick my next focus").click();
  const move = page.getByLabel("Move", { exact: true });
  const save = page.getByRole("button", { name: "Save focus" });
  await move.fill("x".repeat(81));
  await save.click();
  await expect(page.locator("form").getByRole("alert")).toContainText("80 characters");
  await expect(move).toBeFocused();
  await move.fill(" Knee cut pass ");
  await page.getByLabel("Cue (optional)").fill("Keep my elbow tight");
  await save.click();
  await page.getByText("Log training").click();
  await expect(page.getByText("Keep my elbow tight")).toBeVisible();
  await page.getByLabel("Reps").fill("5");
  const log = page.getByRole("button", { name: "Save session" });
  await log.click();
  await expect(page.getByText("Knee cut pass · 5 reps")).toBeVisible();
  await page.getByLabel("Minutes").fill("45");
  await log.click();
  await expect(page.getByRole("status")).toContainText("45 min");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Session saved", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Knee cut pass · 5 reps")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Student" });
  await nav.getByText("Practice").click();
  await page.getByRole("button", { name: "Change" }).click();
  await move.fill("Armbar");
  await save.click();
  await expect(page.getByRole("heading", { name: "Armbar" })).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Armbar" })).toBeVisible();
  await nav.getByText("Today").click();
  await expect(page.getByRole("heading", { name: "Armbar" })).toBeVisible();
  await expect(page.getByText("Knee cut pass · 5 reps")).toBeVisible();
  await page.getByRole("button", { name: "Edit weekly goal" }).click();
  await page.getByRole("button", { name: "3", exact: true }).click();
  await expect(page.getByText("1/3", { exact: true })).toBeVisible();
  await nav.getByText("Progress").click();
  await expect(page.getByText("1 day on the mat")).toBeVisible();
  await expect(page.getByText("1/3", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await nav.getByText("More").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expectCleanPage(health);
});
