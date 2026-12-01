import { test, expect } from "@playwright/test";

test.describe("Dealer Admin: Stock Ageing & Yard Velocity (RPT-01)", () => {
  test("displays KPI summary, oldest-first ageing ledger, and filters by bucket", async ({ page }) => {
    await page.goto("/admin/ageing");

    // 1. Page Heading & KPI cards
    await expect(page.locator("h1")).toContainText("Stock Ageing");
    await expect(page.locator("text=Avg Days in Yard")).toBeVisible();
    await expect(page.locator("text=Capital Locked (Cost)")).toBeVisible();
    await expect(page.locator("text=Accrued Holding Cost")).toBeVisible();

    // 2. Oldest-first ordering (2019 Ford Ranger at 67 days should be first row)
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText("2019 Ford Ranger");
    await expect(rows.first()).toContainText("67 days");

    // 3. Filter to 61+d Critical bucket
    await page.locator("button:has-text('61+d Critical')").click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("2019 Ford Ranger");

    // 4. Restore All Stock
    await page.locator("button:has-text('All Stock')").click();
    await expect(rows).toHaveCount(3);
  });
});
