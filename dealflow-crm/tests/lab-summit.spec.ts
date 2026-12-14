import { expect, test, type Page } from "@playwright/test";

const USER = { email: "e2e@prospect.test", password: "e2e-password-123" };

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(USER.email);
  await page.locator('input[type="password"]').fill(USER.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

const cp = (page: Page, id: string) => page.locator(`#cp-${id}`);

async function check(page: Page, id: string) {
  await cp(page, id).getByRole("button", { name: /^(Check|Try again|Commit prediction|Save answer)$/ }).click();
}

async function waitSaved(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 15_000 });
}

test.describe.configure({ mode: "serial" });

test("Summit lender: full journey from brief to debrief, then switch seats", async ({ page }) => {
  test.setTimeout(240_000);
  page.on("dialog", (d) => d.accept());
  await login(page);

  // Library → case → start (fresh guided attempt).
  await page.goto("/lab");
  await expect(page.getByRole("heading", { name: "Underwriting Lab" })).toBeVisible({ timeout: 30_000 });
  await page.locator('a[href="/lab/summit-lender"]').click();
  await expect(page.getByRole("radio", { name: /Guided/ })).toBeVisible({ timeout: 30_000 });
  const startOver = page.getByRole("button", { name: "Start over" });
  if (await startOver.isVisible()) await startOver.click();
  else await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForURL(/\/lab\/a\//, { timeout: 30_000 });

  // Brief.
  await page.getByLabel("The $25 of adjusted EBITDA").check();
  await page.getByLabel("What would make you walk away from this loan?").fill("If documented EBITDA is below $20 or Crestline leaves.");
  await page.getByRole("button", { name: /Open the deal room/ }).click();

  // Deal room: bridge choice checkpoint, wrong then right.
  await cp(page, "adj").getByLabel("Both: $25").check();
  await check(page, "adj");
  await expect(cp(page, "adj").getByText("Not yet")).toBeVisible();
  await cp(page, "adj").getByRole("button", { name: "Hint" }).click();
  await expect(cp(page, "adj").getByText(/Hint 1/)).toBeVisible();
  await cp(page, "adj").getByLabel("Only the closed legal matter: $23").check();
  await check(page, "adj");
  await expect(cp(page, "adj").getByText("Correct", { exact: true }).first()).toBeVisible();

  // Pin the footnote that reveals the parent exposure, then cite it.
  await page.getByRole("tab", { name: /Customers and contracts/ }).click();
  await page.getByRole("button", { name: "Pin footnote 1 as evidence" }).click();
  await cp(page, "conc").getByRole("checkbox").first().check();
  await check(page, "conc");
  await expect(cp(page, "conc").getByText("Right evidence.")).toBeVisible();

  // Challenge the undocumented route savings; base EBITDA becomes 23.
  await page.getByRole("radiogroup", { name: /Route/i }).getByRole("radio", { name: "Challenge" }).click();
  await expect(page.getByText("$23.00M").first()).toBeVisible();

  // Ask management.
  await page.getByRole("button", { name: "Ask" }).first().click();
  await expect(page.getByText(/New data|Risk flag|Not available/).first()).toBeVisible();

  // Concerns log.
  await page.getByLabel("Concern", { exact: true }).fill("Crestline group is 24% of revenue");
  await page.getByLabel("Source").selectOption({ index: 1 });
  await page.getByLabel("Mitigant").fill("Change-of-control and concentration covenant");
  await page.getByRole("button", { name: "Add concern" }).click();
  await expect(page.getByText("Crestline group is 24% of revenue")).toBeVisible();

  // Reload: everything persists.
  await waitSaved(page);
  await page.reload();
  await page.getByRole("button", { name: /Deal room/ }).click();
  await expect(cp(page, "adj").getByText("Correct", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Crestline group is 24% of revenue")).toBeVisible();

  // Model step.
  await page.getByRole("button", { name: /Model/ }).first().click();
  // FCF with the formula builder: a wrong typed answer first (subtracted PIK), then the formula.
  await cp(page, "fcf").getByLabel("Your answer").fill("8");
  await check(page, "fcf");
  await expect(cp(page, "fcf").getByText(/PIK is non-cash/)).toBeVisible();
  await cp(page, "fcf").getByRole("radio", { name: /Build a formula/ }).click();
  await cp(page, "fcf").getByLabel("Formula").fill("[E] - [CI] - [CX] - [WC] - [TX]");
  await expect(cp(page, "fcf").getByText("= $9.0000M")).toBeVisible();
  await check(page, "fcf");
  await expect(cp(page, "fcf").getByText("Worked answer")).toBeVisible();

  await cp(page, "pik").getByLabel("Added to principal (non-cash)").check();
  await check(page, "pik");
  await cp(page, "receipt").getByLabel("Your answer").fill("14.5");
  await check(page, "receipt");
  await expect(cp(page, "receipt").getByText("Correct", { exact: true }).first()).toBeVisible();
  await cp(page, "multiple").getByLabel("Your answer").fill("10.87");
  await check(page, "multiple");
  await expect(cp(page, "multiple").getByText("Correct", { exact: true }).first()).toBeVisible();

  // Downside is locked until the prediction is committed.
  await expect(page.getByRole("tab", { name: "Downside" })).toBeDisabled();
  await cp(page, "predict").getByLabel("Your answer").fill("4.8");
  await check(page, "predict");
  await expect(page.getByRole("tab", { name: "Downside" })).toBeEnabled();

  // Base on $23: leverage 100 / 23 = 4.35x.
  const lev = page.getByRole("button", { name: /^Closing leverage: / }).first();
  await expect(lev).toContainText("4.35x");
  // Change the face, see the model react, then undo.
  const face = page.locator("#in-face");
  await face.fill("85");
  await face.press("Enter");
  await expect(lev).toContainText("3.70x");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lev).toContainText("4.35x");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(lev).toContainText("3.70x");

  // Formula drawer.
  await lev.click();
  await expect(page.getByRole("dialog")).toContainText("Common mistake");
  await page.keyboard.press("Escape");

  // Downside scenario and compare.
  await page.getByRole("tab", { name: "Downside" }).click();
  await expect(lev).toContainText(/4\.0[45]x/);
  await page.getByRole("tab", { name: "Base" }).click();

  // Sensitivity: preview, cancel, apply.
  await page.getByRole("tab", { name: "Sensitivity" }).click();
  await page.getByRole("button", { name: /Term loan face \$90\.00M, Year 1 EBITDA \$23\.00M/ }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /Term loan face \$90\.00M, Year 1 EBITDA \$23\.00M/ }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(lev).toContainText("3.91x");

  // Solver.
  await page.getByRole("tab", { name: "Solver" }).click();
  await page.getByRole("button", { name: "Largest loan that passes every test" }).click();
  await expect(page.getByText(/Binding test just past the edge/)).toBeVisible();

  // Snapshot + what-changed bridge.
  await page.getByRole("tab", { name: "What changed" }).click();
  await page.getByLabel("Snapshot label").fill("At 90");
  await page.getByRole("button", { name: "Save snapshot" }).click();
  await face.fill("85");
  await face.press("Enter");
  await page.getByLabel("From snapshot").selectOption({ label: "At 90" });
  await expect(page.getByText(/Term loan face: \$90\.00M → \$85\.00M/)).toBeVisible();

  // Terms: negotiate and freeze.
  await page.getByRole("button", { name: /Terms/ }).first().click();
  await page.getByRole("button", { name: /Propose to/ }).click();
  await expect(page.getByText(/Round 1/)).toBeVisible();
  await page.getByLabel("Approve at a smaller size").check();
  await page.getByRole("button", { name: /Freeze terms and decision/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Freeze" }).click();

  // Event.
  await expect(page.getByText("Event · 2026-03-02")).toBeVisible({ timeout: 30_000 });
  await cp(page, "firstFail").getByLabel(/Closing leverage breaks 5\.00x/).check();
  await check(page, "firstFail");
  await cp(page, "gap").getByLabel("Your answer").fill("-1");
  await check(page, "gap");
  await expect(cp(page, "gap").getByText("Sign error")).toBeVisible();
  await cp(page, "gap").getByLabel("Your answer").fill("1");
  await check(page, "gap");
  await cp(page, "maxdebt").getByLabel("Your answer").fill("90");
  await check(page, "maxdebt");
  await expect(cp(page, "maxdebt").getByText("Correct", { exact: true }).first()).toBeVisible();
  await cp(page, "revised").getByLabel(/Resize to \$85/).check();
  await check(page, "revised");
  await page.getByRole("radio").filter({ hasText: "" }).first().isVisible();
  await page.locator('input[name="eventPath"]').first().check();
  await page.getByLabel("Revised decision").selectOption("resize");
  await page.getByLabel("Why you revised").fill("Stress EBITDA of 18 caps debt at 90 before a buffer; 85 keeps leverage at 4.72x.");

  // Committee.
  await page.getByRole("button", { name: /Committee/ }).first().click();
  await page.getByPlaceholder("e.g. Approve $85, not $100").fill("Approve $85, not $100");
  await page.getByPlaceholder("Dollar amount, pricing, key protections").fill("$85 at S+5.5%, 2% amortization, 50% sweep");
  await page.getByPlaceholder("Why this works, in two sentences").fill("Recurring maintenance revenue on $23 of documented EBITDA.");
  await page.getByPlaceholder("What breaks first and by how much").fill("Leverage breaks first under the rebid stress.");
  await page.getByPlaceholder("The structure that protects you").fill("Smaller size and a revolver.");
  await page.getByPlaceholder("The condition that kills the deal").fill("Crestline loss.");
  await page.getByPlaceholder("One fact, with a number").fill("Crestline renewal signed.");
  await page.getByRole("button", { name: /footnote 1/ }).first().click();
  await cp(page, "defend").getByLabel("Your answer").fill("Approve $85: documented EBITDA is $23, stress leverage is the binding constraint, Crestline is 24% so I want a concentration covenant.");
  await cp(page, "defend").getByRole("checkbox").first().check();
  await check(page, "defend");
  await page.getByRole("button", { name: "Face the committee" }).click();
  const answers = page.locator("li").filter({ has: page.getByRole("button", { name: "Answer" }) });
  await expect(answers.first()).toBeVisible();
  const n = await answers.count();
  expect(n).toBeGreaterThanOrEqual(2);
  for (let i = 0; i < n; i++) {
    const li = page.locator("li").filter({ has: page.getByRole("button", { name: "Answer" }) }).first();
    const isText = (await li.getByRole("checkbox").count()) > 0;
    await li.getByLabel("Your answer").fill(isText ? "Leverage at 85 on 18 of EBITDA is 4.72x, inside 5.00x (Exhibit 6)." : "8.59");
    await li.getByRole("button", { name: "Answer" }).click();
    await expect(page.locator("li").filter({ has: page.getByRole("button", { name: "Answer" }) })).toHaveCount(n - i - 1);
  }
  await page.getByRole("button", { name: "Submit to committee" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Submit" }).click();

  // Debrief.
  await expect(page.getByText("Your score")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The discrepancy in the file")).toBeVisible();
  await expect(page.getByText("Checkpoint review")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Submitted" })).toBeVisible();
  // Deck reading: no flags in this run, so 0 of 3 found; the answer overlay opens on the evidence page.
  await expect(page.getByText("0 of 3 found")).toBeVisible();
  await page.getByRole("list", { name: "Where the deck tells on itself" }).getByRole("button", { name: "Page 17 ↗" }).click();
  await expect(page.getByLabel("Go to page")).toHaveValue("17");
  await page.keyboard.press("Escape");

  // Printable memo.
  const url = page.url();
  await page.goto(`${url}/memo`);
  await expect(page.getByText("Approve $85, not $100")).toBeVisible();
  await page.goto(url);

  // Switch seats: the sponsor attempt starts with the lender work carried over.
  await page.getByRole("button", { name: /Switch seat/ }).click();
  await page.waitForURL((u) => u.pathname !== new URL(url).pathname, { timeout: 30_000 });
  await expect(page.getByText(/You switched seats/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /Summit Elevator Services/ })).toContainText("Buyout investor");
});

test("Lab drills grade on the server", async ({ page }) => {
  await login(page);
  await page.goto("/lab/drills?concept=leverage&seed=12345");
  await expect(page.getByRole("heading", { name: "Drills" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Your answer").fill("1");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText(/^Answer: /)).toBeVisible();
  await page.getByRole("button", { name: "New numbers" }).click();
  await expect(page.getByLabel("Your answer")).toBeVisible();
});
