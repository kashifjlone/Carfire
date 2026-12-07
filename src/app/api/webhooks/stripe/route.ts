import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyStripeWebhookSignature } from "@/lib/billing/stripe-adapter";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  const sigHeader = request.headers.get("stripe-signature");

  if (webhookSecret && !webhookSecret.includes("mock")) {
    const isValid = verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid Stripe webhook signature" }, { status: 400 });
    }
  }

  try {
    const event = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: { object?: { metadata?: { dealership_id?: string; plan_id?: string } } };
    };

    const eventType = event.type || "unknown";
    const dealershipId = event.data?.object?.metadata?.dealership_id || null;

    if (dealershipId && process.env.NODE_ENV !== "test") {
      const admin = createServiceRoleClient();
      if (admin) {
        let nextStatus: "active" | "past_due" | "canceled" | null = null;
        if (eventType === "checkout.session.completed" || eventType === "invoice.paid") {
          nextStatus = "active";
        } else if (eventType === "invoice.payment_failed") {
          nextStatus = "past_due";
        } else if (eventType === "customer.subscription.deleted") {
          nextStatus = "canceled";
        }

        if (nextStatus) {
          const planId = event.data?.object?.metadata?.plan_id;
          const updates: Record<string, unknown> = { subscription_status: nextStatus };
          if (planId && ["plan_starter", "plan_growth", "plan_scale"].includes(planId)) {
            updates.plan_id = planId;
          }
          await admin.from("dealerships").update(updates).eq("id", dealershipId);
        }
      }
    }

    return NextResponse.json(
      {
        received: true,
        eventType,
        dealershipId,
        mode: webhookSecret && !webhookSecret.includes("mock") ? "live" : "sandbox",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ error: "Malformed webhook JSON payload" }, { status: 400 });
  }
}
