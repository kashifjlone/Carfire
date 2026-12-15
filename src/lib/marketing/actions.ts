"use server";

import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/rbac";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import { createServiceRoleClient } from "@/lib/supabase/admin";

const SendMarketingEmailSchema = z.object({
  dealershipId: z.string().min(1),
  toEmail: z.string().email("Please enter a valid recipient email"),
  toName: z.string().trim().min(1, "Recipient name is required").max(120),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(5, "Message body is required").max(4000),
});

export async function sendMarketingEmailAction(rawInput: unknown): Promise<{
  success: boolean;
  mode?: "live" | "sandbox";
  error?: string;
}> {
  const parsed = SendMarketingEmailSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid email input",
    };
  }

  const data = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], data.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const result = await sendTransactionalEmail({
    toEmail: data.toEmail,
    toName: data.toName,
    subject: data.subject,
    textContent: data.message,
  });

  if (!result.success) {
    return { success: false, error: result.error || "Email dispatch failed" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      await admin.from("message_logs").insert({
        dealership_id: data.dealershipId,
        channel: "email",
        recipient: data.toEmail,
        context_label: data.subject,
        body: data.message.slice(0, 500),
        status: result.mode === "live" ? "sent" : "sandbox",
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return { success: true, mode: result.mode };
}
