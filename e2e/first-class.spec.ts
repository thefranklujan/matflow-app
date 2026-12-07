/**
 * First class on a phone and a desktop: owner adds a student by name, gets
 * their personal link, checks them in, undoes it, and the link opens the
 * public claim page. Each run uses fresh names.
 */
import { test, expect } from "@playwright/test";
import { storageStatePath } from "./helpers/env";
import { watchPage, expectCleanPage } from "./helpers/test";

const STAMP = String(Date.now()).slice(-5);

test.use({ storageState: storageStatePath("owner-basic") });

for (const [label, size] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]] as const) {
  test(`first class flow: ${label}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "sets its own viewport; run once");
    await page.setViewportSize(size);
    await page.addInitScript(() => sessionStorage.setItem("matflow-launch-played", "1"));
    const health = watchPage(page);
    const v = (l: ReturnType<typeof page.locator>) => l.locator("visible=true").first();
    await page.goto("/app/members");
    await v(page.getByRole("button", { name: "+ Add student" })).click();
    await v(page.getByLabel("First name")).fill(`Lena ${label}${STAMP}`);
    await v(page.getByLabel("Last name")).fill("Look");
    await v(page.getByRole("button", { name: "Add to roster" })).click();
    await expect(v(page.getByRole("status").filter({ hasText: "Added" }))).toBeVisible();
    await v(page.getByLabel("Search roster")).fill(`Lena ${label}${STAMP}`);
    const card = page.locator("li:visible").filter({ hasText: `Lena ${label}${STAMP}` });
    await card.getByRole("button", { name: "Personal link" }).click();
    await expect(card.getByLabel(/Personal link for Lena/)).toBeVisible();
    const link = await card.getByLabel(/Personal link for Lena/).inputValue();

    await page.goto("/app/attendance");
    await expect(v(page.getByLabel("Roll call"))).toBeVisible();
    await v(page.getByLabel("Find a student")).fill(`Lena ${label}${STAMP}`);
    await page.locator("li:visible").filter({ hasText: `Lena ${label}${STAMP}` }).getByRole("checkbox").check();
    await v(page.getByRole("button", { name: /Record Attendance \(1 selected\)/ })).click();
    await expect(v(page.getByRole("status").filter({ hasText: "Saved" }))).toBeVisible();
    await v(page.getByRole("button", { name: new RegExp(`Undo check-in for Lena ${label}${STAMP}`) })).click();
    await expect(v(page.getByRole("status").filter({ hasText: "Removed" }))).toBeVisible();

    await page.context().clearCookies();
    await page.goto(new URL(link).pathname);
    await expect(page.getByRole("link", { name: "Create my account" })).toBeVisible();
    expectCleanPage(health, { allow404: [/avatar|image/] });
  });
}
