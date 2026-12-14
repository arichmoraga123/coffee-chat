import fs from "fs";
import ExcelJS from "exceljs";
import { expect, test, type Page } from "@playwright/test";

const USER = { email: "e2e@prospect.test", password: "e2e-password-123" };

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(USER.email);
  await page.locator('input[type="password"]').fill(USER.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("Excel model: download, edit, upload, review and apply", async ({ page }, info) => {
  test.setTimeout(180_000);
  page.on("dialog", (d) => d.accept());
  await login(page);
  await page.goto("/lab/summit-lender");
  await expect(page.getByRole("radio", { name: /Sandbox/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("radio", { name: /Sandbox/ }).check();
  const startOver = page.getByRole("button", { name: "Start over" });
  if (await startOver.isVisible()) await startOver.click();
  else await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForURL(/\/lab\/a\//, { timeout: 30_000 });
  await page.getByRole("button", { name: /^\d?\s*Model/ }).first().click();

  // Download.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Excel" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^Summit Elevator Services - .*Model\.xlsx$/);
  const file = info.outputPath("model.xlsx");
  await dl.saveAs(file);

  // Edit like a user: Base capex 3.0 → 3.5, challenge the route-savings add-back.
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet("Assumptions")!;
  ws.eachRow((r) => {
    if (r.getCell(9).value === "o:capex") r.getCell(3).value = 3.5;
  });
  const b = wb.getWorksheet("Adjustments")!;
  b.eachRow((r) => {
    if (String(r.getCell(6).value).startsWith("adj:") && String(r.getCell(1).value).includes("route")) r.getCell(3).value = "Challenge";
  });
  const edited = info.outputPath("edited.xlsx");
  await wb.xlsx.writeFile(edited);

  // Upload → review → apply.
  await page.getByLabel("Upload Excel model").setInputFiles(edited);
  const list = page.getByRole("list", { name: "Workbook changes" });
  await expect(list).toBeVisible({ timeout: 15_000 });
  await expect(list).toContainText("Base · Capex");
  await expect(list).toContainText("3.5");
  await expect(list).toContainText("Adjustment · Anticipated route-density savings: accept → challenge");
  await page.screenshot({ path: "test-results/workbook-sync.png" });
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(page.getByText(/Synced \d+ changes? from the workbook/)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 15_000 });

  // A second download carries the synced settings.
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Excel" }).click()]);
  const again = info.outputPath("again.xlsx");
  await dl2.saveAs(again);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(again);
  let capex: unknown = null;
  wb2.getWorksheet("Assumptions")!.eachRow((r) => {
    if (r.getCell(9).value === "o:capex") capex = r.getCell(3).value;
  });
  expect(capex).toBe(3.5);
  let decision: unknown = null;
  wb2.getWorksheet("Adjustments")!.eachRow((r) => {
    if (String(r.getCell(1).value).includes("route")) decision = r.getCell(3).value;
  });
  expect(decision).toBe("Challenge");

  // Uploading an unrelated file is refused.
  const junk = info.outputPath("junk.xlsx");
  fs.writeFileSync(junk, "not a workbook");
  await page.getByLabel("Upload Excel model").setInputFiles(junk);
  await expect(page.getByText("That file isn't a readable .xlsx workbook.")).toBeVisible();
});
