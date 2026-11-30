import { test, expect } from "@playwright/test";

test.describe("Dealer Admin: Accounting & BAS General Ledger", () => {
  test("loads accounting dashboard, KPI stats, and sales ledger", async ({ page }) => {
    await page.goto("/admin/accounting");

    // 1. Page Header & KPI Cards
    await expect(page.locator("h1")).toContainText("Accounting & BAS General Ledger");
    await expect(page.locator("text=Total Vehicle Sales")).toBeVisible();
    await expect(page.locator("text=GST on Sales (BAS 1A)")).toBeVisible();
    await expect(page.locator("text=Vehicle Acquisitions (COGS)")).toBeVisible();
    await expect(page.locator("text=Net Dealer Margin (Profit)")).toBeVisible();

    // 2. ATO Margin Scheme Compliance Banner
    await expect(page.locator("text=Australian Taxation Office (ATO) Margin Scheme Compliance Activated")).toBeVisible();

    // 3. Sales Ledger Table
    await expect(page.locator("text=INV-2024-0412")).toBeVisible();
    await expect(page.locator("text=Michael Chang")).toBeVisible();
    await expect(page.locator("text=Toyota Corolla Ascent Sport")).toBeVisible();
    await expect(page.locator("text=Margin Scheme").first()).toBeVisible();
  });

  test("filters sales by search query and tax treatment scheme", async ({ page }) => {
    await page.goto("/admin/accounting");

    // Search for Michael
    const searchInput = page.locator("input[placeholder*='Search by buyer']");
    await searchInput.fill("Michael");
    await expect(page.locator("text=Michael Chang")).toBeVisible();
    await expect(page.locator("text=Sarah Fitzpatrick")).not.toBeVisible();

    // Clear search
    await searchInput.fill("");
    await expect(page.locator("text=Sarah Fitzpatrick")).toBeVisible();

    // Filter by scheme: Full Taxable
    const schemeSelect = page.locator("select").first();
    await schemeSelect.selectOption("full_taxable");
    await expect(page.locator("text=Apex Logistics Pty Ltd")).toBeVisible();
    await expect(page.locator("text=Michael Chang")).not.toBeVisible();
  });

  test("opens official ATO Tax Invoice modal with compliant GST itemisation", async ({ page }) => {
    await page.goto("/admin/accounting");

    // Click Tax Invoice on first row
    const firstRow = page.locator("tbody tr").first();
    await firstRow.locator("button:has-text('Tax Invoice')").click();

    // Verify Modal Header & Dealer Info
    await expect(page.locator("h2:has-text('TAX INVOICE')")).toBeVisible();
    await expect(page.locator("text=Peninsula Motor Group Pty Ltd")).toBeVisible();
    await expect(page.locator("text=ABN: 12 345 678 901")).toBeVisible();
    await expect(page.locator("text=NSW Licence: MD #089123")).toBeVisible();

    // Verify Buyer & Pricing
    await expect(page.locator("text=Total Drive Away Price:")).toBeVisible();
    await expect(page.locator("text=Australian Taxation Office (ATO) Statutory Notice:")).toBeVisible();
    await expect(page.locator("button:has-text('Print Tax Invoice')")).toBeVisible();

    // Close Modal
    await page.locator("button:has-text('Close')").click();
    await expect(page.locator("h2:has-text('TAX INVOICE')")).not.toBeVisible();
  });
});
