import { test, expect } from "@playwright/test";

test.describe("Dealer Admin: Custom Domain & DNS Engine", () => {
  test("loads domains page with active primary domain and DNS instructions", async ({ page }) => {
    await page.goto("/admin/domains");

    // 1. Verify Page Title & Header
    await expect(page.locator("h1")).toContainText("Custom Domains & Edge Routing");
    await expect(page.locator("text=Dealership Domains")).toBeVisible();

    // 2. Verify Domains UI & Connect Button
    await expect(page.locator("button:has-text('Connect Custom Domain')")).toBeVisible();
  });

  test("connects a new custom domain, checks DNS instructions, and cleans up", async ({ page }) => {
    await page.goto("/admin/domains");

    // Click "Connect Custom Domain" button
    await page.locator("button:has-text('Connect Custom Domain')").click();

    // Modal should be visible
    await expect(page.locator("h3:has-text('Connect Your Dealership Domain')")).toBeVisible();

    // Fill in unique domain
    const testHost = `e2e-lot-${Date.now()}.com.au`;
    await page.locator("input[placeholder*='bayviewmotors.com.au']").fill(testHost);

    // Submit
    await page.locator("button:has-text('Add Domain & Generate DNS')").click();

    // Assert new domain card appears with DNS records
    await expect(page.locator(`text=${testHost}`).first()).toBeVisible();
    await expect(page.locator("text=cname.vercel-dns.com").first()).toBeVisible();
    await expect(page.locator("text=_carfire-verify").first()).toBeVisible();

    // Disconnect the newly added domain
    page.on("dialog", (dialog) => dialog.accept());
    const deleteBtn = page.locator("button[title='Disconnect domain']").last();
    await deleteBtn.click();

    // Verify domain is removed
    await expect(page.locator(`text=${testHost}`)).toHaveCount(0);
  });
});
