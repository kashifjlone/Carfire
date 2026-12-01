import { test, expect } from "@playwright/test";

test.describe("Self-Serve Dealership Onboarding Wizard (ONB-01)", () => {
  test("completes 3-step ABN, branch licence, and subdomain provisioning flow", async ({ page }) => {
    await page.goto("/onboarding");

    await expect(page.locator("h1")).toContainText("Self-Serve Dealership Setup");

    // Step 1: Business & ATO ABN
    await page.locator("input[placeholder*='Parramatta Prestige Motors']").fill("Parramatta Prestige Motors");
    await page.locator("input[placeholder*='51 824 753 556']").fill("51 824 753 556");
    await expect(page.locator("text=✓ Valid ATO ABN Checksum")).toBeVisible();

    await page.locator("input[placeholder*='Craig Evans']").fill("Craig Evans");
    await page.locator("input[placeholder*='0412 345 678']").fill("0412 345 678");
    await page.locator("input[placeholder*='craig@parramattamotors.com.au']").fill("craig@parramattamotors.com.au");
    await page.locator("button:has-text('Next: Branch & Licence')").click();

    // Step 2: Branch & VIC LMCT Licence
    await expect(page.locator("h2:has-text('2. Primary Yard Branch & Licence')")).toBeVisible();
    await page.locator("select[aria-label='Jurisdiction State']").selectOption("VIC");
    await page.locator("input[placeholder*='11223']").fill("11223");
    await page.locator("input[placeholder*='184 Parramatta Rd']").fill("250 Geelong Rd, Footscray VIC 3011");
    await page.locator("button:has-text('Next: Subdomain & Plan')").click();

    // Step 3: Subdomain & Launch
    await expect(page.locator("h2:has-text('3. Choose Subdomain & Launch Trial')")).toBeVisible();
    await expect(page.locator("text=https://parramatta-prestige-motors.carfire.com.au")).toBeVisible();
    await page.locator("button:has-text('Launch Dealership Workspace')").click();

    // Step 4: Provisioned Success
    await expect(page.locator("h2:has-text('Welcome Aboard, Parramatta Prestige Motors!')")).toBeVisible();
    await expect(page.locator("text=51 824 753 556")).toBeVisible();
    await expect(page.locator("text=VIC LMCT #11223")).toBeVisible();
    await expect(page.locator("a:has-text('Import Stock CSV Now')")).toBeVisible();
  });
});
