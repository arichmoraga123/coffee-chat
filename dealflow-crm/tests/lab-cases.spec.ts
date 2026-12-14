import { expect, test, type Page } from "@playwright/test";
import { CASES } from "../src/lib/lab/cases";
import { KEYS } from "../src/lib/lab/keys";
import type { Checkpoint, LabCase, Unit } from "../src/lib/lab/types";

/**
 * One end-to-end journey per playable case, driven by the case definition and its answer key: brief → deal room →
 * model → terms → event → committee → debrief. Numeric answers are typed in display units, so this also checks that
 * every key answer is reachable through the real inputs. Summit's lender seat has its own detailed journey.
 */
const USER = { email: "e2e@prospect.test", password: "e2e-password-123" };

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(USER.email);
  await page.locator('input[type="password"]').fill(USER.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

function display(v: number, unit?: Unit) {
  const x = unit === "pct" || unit === "cents" ? v * 100 : unit === "bps" ? v * 10000 : v;
  return String(Math.round(x * 10000) / 10000);
}

async function answer(page: Page, c: LabCase, cp: Checkpoint) {
  const key = KEYS[c.id].checkpoints[cp.id];
  const box = page.locator(`#cp-${cp.id}`);
  await expect(box).toBeVisible({ timeout: 15_000 });
  if (key.kind === "choice") {
    const opt = cp.options!.find((o) => o.id === key.correct[0])!;
    await box.getByLabel(opt.label, { exact: true }).check();
    await box.getByRole("button", { name: /^(Check|Try again)$/ }).click();
    await expect(box.getByText("Correct", { exact: true }).first()).toBeVisible();
  } else if (key.kind === "numeric") {
    await box.getByLabel("Your answer").fill(display(key.answer, cp.unit));
    await box.getByRole("button", { name: /^(Check|Try again)$/ }).click();
    await expect(box.getByText("Correct", { exact: true }).first(), `${c.id}:${cp.id}`).toBeVisible();
  } else if (key.kind === "prediction") {
    await box.getByLabel("Your answer").fill(display(key.answer, cp.unit));
    await box.getByRole("button", { name: "Commit prediction" }).click();
    await expect(box.getByRole("button", { name: "Commit prediction" })).toHaveCount(0);
  }
}

const auto = (c: LabCase, stage: Checkpoint["stage"]) =>
  c.checkpoints.filter((cp) => cp.stage === stage && ["choice", "numeric", "prediction"].includes(KEYS[c.id].checkpoints[cp.id]?.kind ?? ""));

test.describe.configure({ mode: "serial" });

for (const c of CASES.filter((x) => x.id !== "summit-lender")) {
  test(`${c.title} (${c.seat.label}): brief to debrief`, async ({ page }) => {
    test.setTimeout(180_000);
    page.on("dialog", (d) => d.accept());
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);

    await page.goto(`/lab/${c.id}`);
    await expect(page.getByRole("radio", { name: /Guided/ })).toBeVisible({ timeout: 30_000 });
    const startOver = page.getByRole("button", { name: "Start over" });
    if (await startOver.isVisible()) await startOver.click();
    else await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.waitForURL(/\/lab\/a\//, { timeout: 30_000 });

    // Brief.
    await page.getByLabel(c.firstChoice.options[0].label, { exact: true }).check();
    await page.getByLabel(c.walkAwayPrompt).fill("If the numbers that matter can't be documented.");
    await page.getByRole("button", { name: /Open the deal room/ }).click();

    // Deal room and model checkpoints.
    for (const cp of auto(c, "diligence")) await answer(page, c, cp);
    await page.getByRole("button", { name: /Model/ }).first().click();
    for (const cp of auto(c, "model")) await answer(page, c, cp);
    expect(await page.getByRole("button", { name: /Show formula\.$/ }).count()).toBeGreaterThanOrEqual(c.headline.length);

    // Terms: propose as-is, invest, freeze.
    await page.getByRole("button", { name: /Terms/ }).first().click();
    await page.getByRole("button", { name: /Propose to/ }).click();
    await expect(page.getByText(/Negotiation log|counter|accept/i).first()).toBeVisible();
    await page.getByLabel(c.seat.actions[0].label, { exact: true }).check();
    await page.getByRole("button", { name: /Freeze terms and decision/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Freeze" }).click();

    // Event.
    await expect(page.getByText(KEYS[c.id].event.title).first()).toBeVisible({ timeout: 15_000 });
    for (const cp of auto(c, "event")) await answer(page, c, cp);
    await page.locator('input[name="eventPath"]').first().check();

    // Committee and submit.
    await page.getByRole("button", { name: /Committee/ }).first().click();
    await page.getByRole("button", { name: "Submit to committee" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Submitted" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/\/ ?100/).first()).toBeVisible();
    await expect(page.getByText(KEYS[c.id].discrepancy.title).first()).toBeVisible();

    expect(errors, "no uncaught page errors").toEqual([]);
  });
}

test("Library: track and specialty filters", async ({ page }) => {
  await login(page);
  await page.goto("/lab");
  const cards = page.getByRole("list", { name: "Cases" }).locator("> li");
  await expect(cards).toHaveCount(CASES.length);
  await page.getByLabel("Track").selectOption("private_credit");
  await expect(cards).toHaveCount(CASES.filter((c) => c.track === "private_credit").length);
  await page.getByLabel("Specialty").selectOption("structured_credit");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Lakeside Auto Receivables Trust 2026-1");
  await expect(cards.first()).toContainText("Specialty · Structured credit");
  await page.getByLabel("Specialty").selectOption("core");
  await expect(cards).toHaveCount(CASES.filter((c) => c.track === "private_credit" && c.strategy === "private_credit").length);
  await page.getByLabel("Track").selectOption("all");
  await expect(page.getByLabel("Specialty").locator("option")).toHaveCount(2 + new Set(CASES.filter((c) => c.strategy !== c.track).map((c) => c.strategy)).size);
});
