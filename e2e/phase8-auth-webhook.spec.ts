import { test, expect } from "@playwright/test";

test.describe("Phase 8: Dealer Auth (/login) & Stripe Webhook Adapter", () => {
  test("signs in via 1-Click Demo Dealer button on /login and lands on /admin/inventory", async ({ page }) => {
    await page.goto("/login");

    await expect(page.locator("h1")).toContainText("Dealer Admin Sign In");
    await expect(page.locator("button:has-text('Sign In to Dealership')")).toBeVisible();

    await page.locator("button:has-text('1-Click Demo Dealer Sign-In')").click();
    await page.waitForURL("**/admin/inventory");
    await expect(page.locator("h1")).toContainText("Stock Inventory");
  });

  test("processes Stripe webhook events at /api/webhooks/stripe", async ({ request }) => {
    const res = await request.post("/api/webhooks/stripe", {
      data: {
        id: "evt_sandbox_1",
        type: "checkout.session.completed",
        data: {
          object: {
            metadata: {
              dealership_id: "dlr-demo-1",
              plan_id: "plan_growth",
            },
          },
        },
      },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(body.eventType).toBe("checkout.session.completed");
    expect(body.dealershipId).toBe("dlr-demo-1");
  });
});
