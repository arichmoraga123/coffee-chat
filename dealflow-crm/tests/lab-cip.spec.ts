import { expect, test, type Page } from "@playwright/test";

const USER = { email: "e2e@prospect.test", password: "e2e-password-123" };

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(USER.email);
  await page.locator('input[type="password"]').fill(USER.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function waitSaved(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 15_000 });
}

test("deck files need a signed-in Lab user", async ({ request }) => {
  const pdf = await request.get("/api/lab/cip/summit-lender/pdf");
  expect(pdf.status()).toBe(401);
  const layout = await request.get("/api/lab/cip/summit-lender");
  expect(layout.status()).toBe(401);
});

test("Seller deck: read, flag, request a data-room document", async ({ page }) => {
  test.setTimeout(180_000);
  page.on("dialog", (d) => d.accept());
  await login(page);
  // Unknown case ids never reach the filesystem.
  expect((await page.request.get("/api/lab/cip/..%2F..%2Fpackage/pdf")).status()).toBe(404);

  await page.goto("/lab/summit-lender");
  await expect(page.getByRole("radio", { name: /Guided/ })).toBeVisible({ timeout: 30_000 });
  const startOver = page.getByRole("button", { name: "Start over" });
  if (await startOver.isVisible()) await startOver.click();
  else await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForURL(/\/lab\/a\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Open the deck" }).click();
  const deck = page.getByTestId("cip-deck");
  await expect(deck).toBeVisible();
  // The cover renders: the canvas has non-white pixels.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const cv = document.querySelector('[data-testid="cip-deck"] canvas') as HTMLCanvasElement | null;
          if (!cv || !cv.width) return 0;
          const d = cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height).data;
          let ink = 0;
          for (let i = 0; i < d.length; i += 400) if (d[i] < 200) ink++;
          return ink;
        }),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(50);

  // Contents entries jump pages.
  await page.getByLabel("Go to page").selectOption("2");
  await deck.getByRole("button", { name: /^Contents: .*Customers and contracts/ }).first().click();
  await expect(page.getByLabel("Go to page")).toHaveValue("17");

  // Press a table row, then flag it.
  await deck.getByRole("button", { name: "Table row: Crestline Residential LLC" }).click();
  await expect(page.getByTestId("deck-selection")).toContainText("Crestline Residential LLC");
  await page.getByRole("button", { name: "Flag this" }).click();
  await expect(page.getByRole("list", { name: "Your flags" }).locator("li")).toHaveCount(1);

  // Draw a box over the note that names the parent company (evidence; not a pressable element).
  await page.getByRole("button", { name: "Flag a passage" }).click();
  const overlay = page.getByTestId("deck-overlay");
  const box = (await overlay.boundingBox())!;
  const ev = await page.request.get("/api/lab/cip/summit-lender").then((r) => r.json());
  expect(JSON.stringify(ev)).not.toContain("Crestline Property Management Group\",\"page"); // no evidence list in the layout
  await page.mouse.move(box.x + box.width * 0.04, box.y + box.height * 0.58);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.96, box.y + box.height * 0.66, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("list", { name: "Your flags" }).locator("li")).toHaveCount(2);
  await page.getByRole("button", { name: /Drawing: drag a box/ }).click();

  // Data room index row → request the document (counts as a management question).
  await page.getByLabel("Go to page").selectOption("13");
  await deck.getByRole("button", { name: "Data room index: Legal settlement agreement and payment confirmation" }).click();
  await page.getByRole("button", { name: "Request this document" }).click();
  await expect(page.getByTestId("deck-selection").getByTestId("data-room-doc")).toContainText("Data room 4.2");
  await waitSaved(page);

  // Flags survive a reload.
  await page.reload();
  await page.getByRole("button", { name: "Open the deck" }).click();
  await expect(page.getByRole("list", { name: "Your flags" }).locator("li")).toHaveCount(2);
  await page.getByLabel("Go to page").selectOption("17");
  await expect(page.getByTestId("cip-deck").locator(".animate-spin")).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: "test-results/cip-deck.png" });
});
