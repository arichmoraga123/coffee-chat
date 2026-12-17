import { expect, test } from "@playwright/test";

// Needs DEMO_ENABLED=true on the dev server.
test("Demo: start a sandbox, use own data, hit the fences", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL("**/dashboard", { timeout: 60_000 });
  await expect(page.getByText("You're in the demo.")).toBeVisible();

  await page.goto("/contacts");
  await expect(page.getByText("Alex Morgan").first()).toBeVisible();
  await page.goto("/club");
  await expect(page.getByRole("heading", { name: "Demo Capital Club" })).toBeVisible();

  await page.goto("/messages");
  await expect(page).toHaveURL(/\/demo\/locked\?f=messages/);
  await page.goto("/lab/meadow-dental");
  await expect(page).toHaveURL(/f=lab-case/);

  const call = (method: string, url: string, body?: unknown) =>
    page.evaluate(async ([m, u, b]) => (await fetch(u as string, { method: m as string, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined })).status, [method, url, body]);
  expect(await call("POST", "/api/emails/generate", {})).toBe(403);
  expect(await call("GET", "/api/admin/users")).toBe(403);
  expect(await call("PATCH", "/api/user/me", { name: "x" })).toBe(403);
  expect(await call("POST", "/api/lab/attempts", { caseId: "meadow-dental", mode: "guided" })).toBe(403);
  expect(await call("POST", "/api/lab/attempts", { caseId: "summit-lender", mode: "guided" })).toBe(200);
});
