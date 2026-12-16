"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { recordInboundQuoteSubmission } from "@/lib/super-admin/quotes";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { checkFormRateLimit } from "@/lib/security/rate-limit";

const QuoteRequestSchema = z.object({
  dealershipName: z.string().trim().min(2, "Dealership name is required").max(100),
  contactName: z.string().trim().min(2, "Your name is required").max(80),
  email: z.string().email("Please enter a valid work email"),
  phone: z
    .string()
    .regex(/^(\+?61|0)[2-478](?:[ -]?[0-9]){8}$/, "Please enter a valid Australian phone number"),
  state: z.enum(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"]),
  stockSize: z.enum(["1-25", "26-50", "51-100", "100+"]),
  notes: z.string().trim().max(500).optional(),
  honeypot: z.string().max(0, "Spam detected").optional().default(""),
  turnstileToken: z.string().optional().default(""),
});

export async function submitDealerQuoteAction(
  rawInput: unknown
): Promise<{ success: boolean; message?: string; error?: string }> {
  const parsed = QuoteRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Please check your quote details.",
    };
  }

  const d = parsed.data;
  if (process.env.NODE_ENV !== "test") {
    const headerStore = await headers();
    const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    const turnstileResult = await verifyTurnstileToken({
      token: d.turnstileToken,
      remoteIp: clientIp,
    });
    if (!turnstileResult.success) {
      return {
        success: false,
        error: "Security verification failed. Please complete the Turnstile check and try again.",
      };
    }

    const rateLimit = await checkFormRateLimit({
      dealershipId: "platform-quote",
      clientIp,
      email: d.email,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: "Too many quote requests. Please wait a few minutes and try again.",
      };
    }
  }

  await recordInboundQuoteSubmission({
    dealershipName: d.dealershipName,
    contactName: d.contactName,
    email: d.email,
    phone: d.phone,
    state: d.state,
    stockSize: d.stockSize,
    notes: d.notes,
  });

  await sendTransactionalEmail({
    toEmail: process.env.BREVO_SENDER_EMAIL || "sales@carfire.com.au",
    toName: "Carfire Australia Sales",
    subject: `New Dealer Demo Request: ${d.dealershipName} (${d.state} • ${d.stockSize} cars)`,
    textContent: `Dealership: ${d.dealershipName}\nContact: ${d.contactName}\nEmail: ${d.email}\nPhone: ${d.phone}\nState: ${d.state}\nStock Size: ${d.stockSize}\nNotes: ${d.notes || "None"}`,
  });

  return {
    success: true,
    message: `Thanks ${d.contactName}! Our Australian onboarding team will contact you within 1 business day.`,
  };
}
