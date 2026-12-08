import { test, expect } from "@playwright/test";

test.describe("Phase 7: Portal Syndication & Two-Way SMS (FED-02 & CRM-07)", () => {
  test("loads /admin/syndication and serves live Carsales XML & Drive JSON feeds", async ({ page, request }) => {
    await page.goto("/admin/syndication");

    await expect(page.locator("h1")).toContainText("Portal Syndication & Feeds");
    await expect(page.locator("h2:has-text('Carsales / Nexgate (TPLS)')")).toBeVisible();
    await expect(page.locator("h2:has-text('Gumtree / Autotrader Dealer Central')")).toBeVisible();
    await expect(page.locator("h2:has-text('Drive.com.au')")).toBeVisible();

    const carsalesRes = await request.get("/api/feeds/portals?portal=carsales");
    expect(carsalesRes.status()).toBe(200);
    const xml = await carsalesRes.text();
    expect(xml).toContain("<CarsalesTPLSFeed>");
    expect(xml).toMatch(/<DriveAwayPrice>\d+\.\d{2}<\/DriveAwayPrice>/);

    const driveRes = await request.get("/api/feeds/portals?portal=drive");
    expect(driveRes.status()).toBe(200);
    const json = await driveRes.json();
    expect(json.count).toBeGreaterThanOrEqual(1);
  });

  test("sends Two-Way SMS from CRM Lead card and enforces Spam Act STOP opt-out", async ({ page }) => {
    await page.goto("/admin/leads");

    // Open SMS modal on first lead
    await page.locator("button:has-text('SMS')").first().click();
    await expect(page.locator("h2:has-text('Two-Way SMS')")).toBeVisible();

    // Send outbound SMS
    await page.locator("button:has-text('Send SMS')").click();
    await expect(page.locator("text=Reply STOP to opt out.").first()).toBeVisible();

    // Simulate Buyer STOP and verify outbound blocking
    await page.locator("button:has-text('Simulate Buyer STOP')").click();
    await expect(page.locator("text=Contact Opted Out (STOP received)")).toBeVisible();
    await expect(page.locator("button:has-text('Send SMS')")).toBeDisabled();

    await page.locator("button[aria-label='Close SMS Modal']").click();
    await expect(page.locator("h2:has-text('Two-Way SMS')")).not.toBeVisible();
  });
});
