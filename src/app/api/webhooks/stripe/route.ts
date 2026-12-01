import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyStripeWebhookSignature } from "@/lib/billing/stripe-adapter";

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
