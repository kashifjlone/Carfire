import crypto from "crypto";
import { SAAS_PLANS } from "./stripe";

export interface CheckoutSessionResult {
  success: boolean;
  mode: "live" | "sandbox";
  sessionId: string;
  checkoutUrl: string;
  error?: string;
}

/**
 * Creates a Stripe Australia AUD Checkout Session (10% GST automatic tax).
 * Automatically runs in sandbox mode when STRIPE_SECRET_KEY is not configured.
 */
export async function createStripeCheckoutSession(params: {
  dealershipId: string;
  planId: string;
  customerEmail: string;
  returnUrl: string;
}): Promise<CheckoutSessionResult> {
  const plan = SAAS_PLANS.find((p) => p.id === params.planId) || SAAS_PLANS[1];
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  if (!stripeKey || stripeKey.includes("mock") || stripeKey.includes("your_")) {
    const sandboxId = `cs_sandbox_${Date.now()}`;
    return {
      success: true,
      mode: "sandbox",
      sessionId: sandboxId,
      checkoutUrl: `${params.returnUrl}?session_id=${sandboxId}&plan=${plan.id}&mode=sandbox`,
    };
  }

  const body = new URLSearchParams({
    mode: "subscription",
    customer_email: params.customerEmail,
    success_url: `${params.returnUrl}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.returnUrl}?canceled=true`,
    "line_items[0][price_data][currency]": "aud",
    "line_items[0][price_data][product_data][name]": `Carfire Australia — ${plan.name}`,
    "line_items[0][price_data][unit_amount]": String(plan.priceAudMonthly * 100),
    "line_items[0][price_data][recurring][interval]": "month",
    "line_items[0][quantity]": "1",
    "subscription_data[trial_period_days]": "14",
    "metadata[dealership_id]": params.dealershipId,
    "metadata[plan_id]": plan.id,
  });

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      success: false,
      mode: "live",
      sessionId: "",
      checkoutUrl: "",
      error: `Stripe error: ${errText}`,
    };
  }

  const session = (await res.json()) as { id: string; url: string };
  return {
    success: true,
    mode: "live",
    sessionId: session.id,
    checkoutUrl: session.url,
  };
}

/**
 * Verifies Stripe webhook HMAC-SHA256 signature (`t=...,v1=...`).
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k?.trim(), v?.trim()];
    })
  );

  const timestamp = parts["t"];
  const sigV1 = parts["v1"];
  if (!timestamp || !sigV1) return false;

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(sigV1, "hex"));
  } catch {
    return false;
  }
}
