"use server";

import { headers } from "next/headers";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createStripeCheckoutSession } from "./stripe-adapter";

export interface BillingActionResult {
  success: boolean;
  mode: "live" | "sandbox";
  redirectUrl?: string;
  message?: string;
  error?: string;
}

export async function startPlanCheckoutAction(planId: string): Promise<BillingActionResult> {
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized || !rbac.context) {
    return {
      success: false,
      mode: "sandbox",
      error: rbac.error || "Only dealership Owners or Admins can manage billing.",
    };
  }

  let customerEmail = "billing@carfire.com.au";
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: dealer } = await admin
      .from("dealerships")
      .select("email")
      .eq("id", rbac.context.dealershipId)
      .maybeSingle();

    if (dealer?.email) {
      customerEmail = dealer.email;
    }
  }

  let origin = "https://carfire-australia.vercel.app";
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (host) {
      origin = `${host.includes("localhost") ? "http" : "https"}://${host}`;
    }
  } catch {
    // Fallback outside request context
  }

  const checkout = await createStripeCheckoutSession({
    dealershipId: rbac.context.dealershipId,
    planId,
    customerEmail,
    returnUrl: `${origin}/admin/billing`,
  });

  if (!checkout.success) {
    return {
      success: false,
      mode: checkout.mode,
      error: checkout.error || "Failed to initialize Stripe Checkout.",
    };
  }

  return {
    success: true,
    mode: checkout.mode,
    redirectUrl: checkout.checkoutUrl,
    message:
      checkout.mode === "sandbox"
        ? `Sandbox checkout simulated for ${planId}. Add STRIPE_SECRET_KEY in Vercel to launch live AUD Stripe Checkout.`
        : "Redirecting to Stripe Checkout...",
  };
}

export async function openStripePortalAction(): Promise<BillingActionResult> {
  const rbac = await requireTenantRole(["owner", "admin"]);
  if (!rbac.authorized) {
    return {
      success: false,
      mode: "sandbox",
      error: rbac.error || "Forbidden",
    };
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey || stripeKey.includes("mock") || stripeKey.includes("your_")) {
    return {
      success: true,
      mode: "sandbox",
      message:
        "Stripe Billing Portal is in sandbox mode. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Vercel when ready for live billing.",
    };
  }

  return {
    success: true,
    mode: "live",
    message: "Select a plan below to start or update your Stripe subscription.",
  };
}
