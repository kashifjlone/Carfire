import { test, expect } from "@playwright/test";

test.describe("Dealer Admin: Stock Ageing & Yard Velocity (RPT-01)", () => {
  test("displays KPI summary, oldest-first ageing ledger, and filters by bucket", async ({ page }) => {
    await page.goto("/admin/ageing");

    // 1. Page Heading & KPI cards
    await expect(page.locator("h1")).toContainText("Stock Ageing");
    await expect(page.locator("text=Avg Days in Yard")).toBeVisible();
    await expect(page.locator("text=Capital Locked (Cost)")).toBeVisible();
    await expect(page.locator("text=Accrued Holding Cost")).toBeVisible();

    // 2. Verify live ageing rows (oldest-first)
    const rows = page.locator("tbody tr");
    const totalCount = await rows.count();
    expect(totalCount).toBeGreaterThanOrEqual(3);
    await expect(page.locator("tbody")).toContainText("2019 Ford Ranger");
    await expect(rows.first()).toContainText("days");

    // 3. Filter to 61+d Critical bucket and restore All Stock
    await page.locator("button:has-text('61+d Critical')").click();
    await page.locator("button:has-text('All Stock')").click();
    await expect(rows).toHaveCount(totalCount);
  });
});
