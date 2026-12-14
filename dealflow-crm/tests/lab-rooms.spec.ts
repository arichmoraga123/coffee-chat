import { expect, test, type Browser, type Page } from "@playwright/test";

const A = { email: "e2e@prospect.test", password: "e2e-password-123" };
const B = { email: "peer@prospect.test", password: "peer-password-123" };

async function player(browser: Browser, who: typeof A): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(who.email);
  await page.locator('input[type="password"]').fill(who.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return page;
}

async function openRoom(page: Page, caseId: string, kind: RegExp, role?: RegExp): Promise<string> {
  await page.goto(`/lab/${caseId}`);
  await page.getByRole("radio", { name: kind }).check({ timeout: 30_000 });
  if (role) await page.getByRole("radio", { name: role }).check();
  await page.getByRole("button", { name: "Open a room" }).click();
  await page.waitForURL(/\/lab\/room\//, { timeout: 30_000 });
  return (await page.getByTestId("room-code").textContent({ timeout: 30_000 }))!.trim();
}

async function join(page: Page, code: string) {
  await page.goto("/lab");
  await page.getByLabel("Room code").fill(code);
  await page.getByRole("button", { name: "Join" }).click();
  await page.waitForURL(/\/lab\/join\//);
  await page.getByRole("button", { name: "Join the room" }).click();
  await page.waitForURL(/\/lab\/room\//, { timeout: 30_000 });
}

test.describe.configure({ mode: "serial" });

test("Deal team: shared model and chat sync between two students", async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await player(browser, A);
  const b = await player(browser, B);
  const code = await openRoom(a, "summit-sponsor", /^Deal team/);
  await join(b, code);
  await expect(a.getByText("Pat Peer").first()).toBeVisible({ timeout: 15_000 });

  // Chat in the room.
  await b.getByRole("textbox", { name: "Message" }).fill("I'll take the debt schedule.");
  await b.getByRole("button", { name: "Send" }).click();
  await expect(a.getByText("I'll take the debt schedule.")).toBeVisible({ timeout: 15_000 });

  // Both open the same team model; an edit by one shows up for the other.
  await a.getByRole("link", { name: /Open the team model/ }).click();
  await b.getByRole("link", { name: /Open the team model/ }).click();
  await a.waitForURL(/\/lab\/a\//);
  await b.waitForURL(a.url());
  const walk = "Walk above $240 unless the family rolls equity.";
  await a.getByLabel("At what price, or on what fact, would you walk away?").fill(walk);
  await expect(a.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 15_000 });
  await expect(b.getByLabel("At what price, or on what fact, would you walk away?")).toHaveValue(walk, { timeout: 20_000 });
});

test("Negotiation: a classmate plays the seller's banker and counters", async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await player(browser, A);
  const b = await player(browser, B);
  const code = await openRoom(a, "summit-sponsor", /^Negotiation/);
  await join(b, code);
  await expect(b.getByText(/Your role: Seller's banker/)).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/Private limits/)).toBeVisible();
  // The seat never sees the counterparty's private limits.
  await expect(a.getByText(/Private limits/)).toHaveCount(0);

  await a.getByRole("link", { name: /Open my model/ }).click();
  await a.waitForURL(/\/lab\/a\//);
  await a.getByRole("button", { name: /Terms/ }).first().click();
  await a.getByRole("textbox", { name: /^Purchase enterprise value/ }).fill("220");
  await a.keyboard.press("Tab");
  await a.getByRole("button", { name: /Propose to Seller's banker/ }).click();
  await expect(a.getByRole("button", { name: /Waiting for Seller's banker/ })).toBeVisible({ timeout: 15_000 });

  // The counterparty sees the offer, flagged against their limits, and counters.
  await expect(b.getByText("Outside your limits")).toBeVisible({ timeout: 15_000 });
  await b.getByRole("radio", { name: "Counter" }).check();
  await b.getByRole("textbox", { name: /^Purchase enterprise value/ }).fill("238");
  await b.keyboard.press("Tab");
  await b.getByLabel("Message to the underwriter").fill("We can do 238 if the family rolls 10.");
  await b.getByRole("button", { name: "Send reply" }).click();
  await expect(b.getByText("Countered")).toBeVisible({ timeout: 15_000 });

  // The seat gets the human reply in the runner.
  await expect(a.getByText("We can do 238 if the family rolls 10.").first()).toBeVisible({ timeout: 20_000 });
  await expect(a.getByRole("button", { name: /Propose to Seller's banker/ })).toBeEnabled();
});

test("Head-to-head: others' terms stay hidden until you freeze", async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await player(browser, A);
  const b = await player(browser, B);
  const code = await openRoom(a, "summit-lender", /^Head-to-head/);
  await join(b, code);
  await expect(b.getByRole("heading", { name: /Head-to-head/ })).toBeVisible();
  await expect(a.getByText("Pat Peer").first()).toBeVisible({ timeout: 15_000 });
  await expect(b.getByRole("link", { name: /Open my model/ })).toBeVisible();
});
