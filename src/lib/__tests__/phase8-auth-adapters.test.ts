import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  createStripeCheckoutSession,
  verifyStripeWebhookSignature,
} from "@/lib/billing/stripe-adapter";
import { sendLeadNotificationEmail } from "@/lib/notifications/email";
import { fetchTenantVehicles } from "@/lib/supabase/queries";

describe("Phase 8: Stripe AU, Brevo Email & Supabase Data Adapters", () => {
  it("creates Stripe checkout session in sandbox mode when STRIPE_SECRET_KEY is absent", async () => {
    const res = await createStripeCheckoutSession({
      dealershipId: "dlr-1",
      planId: "plan_growth",
      customerEmail: "owner@yard.com.au",
      returnUrl: "https://carfire-australia.vercel.app/admin/billing",
    });

    expect(res.success).toBe(true);
    expect(res.mode).toBe("sandbox");
    expect(res.checkoutUrl).toContain("plan=plan_growth");
  });

  it("verifies Stripe HMAC-SHA256 webhook signatures accurately", () => {
    const secret = "whsec_test_secret_123";
    const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    const ts = "1700000000";
    const sig = crypto.createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex");

    expect(verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeWebhookSignature(payload, `t=${ts},v1=deadbeef`, secret)).toBe(false);
    expect(verifyStripeWebhookSignature(payload, null, secret)).toBe(false);
  });

  it("dispatches Brevo lead email in sandbox mode when BREVO_API_KEY is absent", async () => {
    const res = await sendLeadNotificationEmail({
      toEmail: "sales@yard.com.au",
      dealerName: "Peninsula Motor Group",
      buyerName: "Liam O'Connor",
      vehicleTitle: "2021 Toyota RAV4 GXL",
      message: "Interested in inspection.",
    });

    expect(res.success).toBe(true);
    expect(res.mode).toBe("sandbox");
  });

  it("falls back safely to SAMPLE_VEHICLES when Supabase is in demo/offline state", async () => {
    const res = await fetchTenantVehicles("00000000-0000-0000-0000-000000000001");
    expect(res.vehicles.length).toBeGreaterThanOrEqual(3);
  });
});
