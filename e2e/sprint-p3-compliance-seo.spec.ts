import { test, expect } from "@playwright/test";

test.describe("Sprint P3: APP 8 Privacy Policy & Dynamic SEO Sitemap", () => {
  test("renders APP 8 overseas disclosure on /privacy", async ({ page }) => {
    await page.goto("/privacy");

    await expect(page.locator("h1")).toContainText("Privacy Policy & APP 8 Disclosure");
    await expect(page.locator("text=Sydney, Australia")).toBeVisible();
    await expect(page.locator("text=Pakistan")).toBeVisible();
    await expect(page.locator("text=Spam Act 2003")).toBeVisible();
  });

  test("serves dynamic XML sitemap at /sitemap.xml", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/storefront");
    expect(xml).toContain("/privacy");
    expect(xml).toContain("/vehicles/");
  });
});
