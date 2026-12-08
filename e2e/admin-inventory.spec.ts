import { test, expect } from "@playwright/test";

test.describe("Dealer Admin: Inventory & Stock Management", () => {
  test("loads inventory table with KPI stats", async ({ page }) => {
    await page.goto("/admin/inventory");

    // 1. Verify Page Title & KPIs
    await expect(page.locator("h1")).toContainText("Stock Inventory");
    await expect(page.locator("text=Total Vehicles")).toBeVisible();
    await expect(page.locator("text=Live on Storefront")).toBeVisible();

    // 2. Table rows (live DB has >= 3 vehicles)
    const rows = page.locator("tbody tr");
    expect(await rows.count()).toBeGreaterThanOrEqual(3);
    await expect(page.locator("tbody")).toContainText("2021 Toyota RAV4");
    await expect(page.locator("tbody")).toContainText("$34,990");
  });

  test("opens Add Vehicle modal and enforces ACL single price rule", async ({ page }) => {
    await page.goto("/admin/inventory");

    // Click Add Vehicle button
    await page.locator("button:has-text('Add Vehicle')").click();

    // Verify modal appears
    await expect(page.locator("h2:has-text('Add Vehicle to Inventory')")).toBeVisible();

    // Check ACL Single Price banner
    await expect(page.locator("text=Advertised Pricing (ACL s 48 Single Price Rule)")).toBeVisible();
    await expect(page.locator("text=Internal Financials (Private — Owner/Manager Only)")).toBeVisible();

    // Close modal
    await page.locator("button:has-text('Cancel')").click();
    await expect(page.locator("h2:has-text('Add Vehicle to Inventory')")).not.toBeVisible();
  });

  test("toggles vehicle publication status", async ({ page }) => {
    await page.goto("/admin/inventory");

    // Find a published row by its stock number so locator stays pinned after toggle
    const targetRow = page.locator("tbody tr", { has: page.locator("button[title='Unpublish']") }).first();
    const stockText = (await targetRow.locator("td").nth(1).innerText()).split("\n")[0].trim();
    const pinnedRow = page.locator("tbody tr", { hasText: stockText }).first();

    await pinnedRow.locator("button[title='Unpublish']").click();
    await expect(pinnedRow).toContainText("draft");

    // Restore back to published so storefront stays consistent
    await pinnedRow.locator("button[title='Publish Online']").click();
    await expect(pinnedRow).toContainText("published");
  });

  test("runs 1-click PPSR search and displays official government search certificate", async ({ page }) => {
    await page.goto("/admin/inventory");

    // Click PPSR trigger on first vehicle row
    const firstRow = page.locator("tbody tr").first();
    const ppsrBtn = firstRow.locator("button:has-text('Clear Title'), button:has-text('Run PPSR Check')").first();
    await expect(ppsrBtn).toBeVisible();
    await ppsrBtn.click();

    // Verify PPSR Search Certificate Modal
    await expect(page.locator("h2:has-text('PPSR Search Certificate')")).toBeVisible();
    await expect(page.locator("text=Clear Title Guaranteed")).toBeVisible();
    await expect(page.locator("text=Stolen Vehicle Register:")).toBeVisible();
    await expect(page.locator("text=NOT REPORTED STOLEN")).toBeVisible();
    await expect(page.locator("text=Written-Off Register (WOVR):")).toBeVisible();
    await expect(page.locator("text=NO RECORD")).toBeVisible();
    await expect(page.locator("button:has-text('Print Official Certificate')")).toBeVisible();

    // Close certificate modal
    await page.locator("button:has-text('Close')").click();
    await expect(page.locator("h2:has-text('PPSR Search Certificate')")).not.toBeVisible();
  });

  test("opens Printable Windscreen Window Card with QR code and state selector", async ({ page }) => {
    await page.goto("/admin/inventory");

    const firstRow = page.locator("tbody tr").first();
    await firstRow.locator("button:has-text('Window Card')").click();

    await expect(page.locator("h2:has-text('Printable Windscreen Window Card')")).toBeVisible();
    await expect(page.locator("text=ACL Single Price • Drive Away")).toBeVisible();
    await expect(page.locator("text=NSW Fair Trading • Form 5 Dealer's Notice (Windscreen)")).toBeVisible();
    await expect(page.locator("[data-testid='window-card-qr'] svg")).toBeVisible();

    // Switch state to QLD and verify Form 12 notice
    await page.locator("select[aria-label='Jurisdiction State']").selectOption("QLD");
    await expect(page.locator("text=QLD Office of Fair Trading • Form 12 Statutory Notice")).toBeVisible();

    // Close modal
    await page.locator("button[aria-label='Close Window Card']").click();
    await expect(page.locator("h2:has-text('Printable Windscreen Window Card')")).not.toBeVisible();
  });
});
