import { createServiceRoleClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/notifications/email";

export type TrialReminderMilestone = "7d" | "3d" | "1d";

export function evaluateTrialReminderMilestone(params: {
  trialEndsAt: string | null | undefined;
  alreadySent?: string[];
  nowMs?: number;
}): { milestone: TrialReminderMilestone | null; daysRemaining: number | null } {
  if (!params.trialEndsAt) {
    return { milestone: null, daysRemaining: null };
  }

  const endsMs = new Date(params.trialEndsAt).getTime();
  if (Number.isNaN(endsMs)) {
    return { milestone: null, daysRemaining: null };
  }

  const nowMs = params.nowMs ?? Date.now();
  const daysRemaining = Math.ceil((endsMs - nowMs) / 86_400_000);
  if (daysRemaining < 0) {
    return { milestone: null, daysRemaining };
  }

  const sent = new Set(params.alreadySent || []);
  let candidate: TrialReminderMilestone | null = null;
  if (daysRemaining <= 1) {
    candidate = "1d";
  } else if (daysRemaining <= 3) {
    candidate = "3d";
  } else if (daysRemaining <= 7) {
    candidate = "7d";
  }

  if (candidate && sent.has(candidate)) {
    return { milestone: null, daysRemaining };
  }

  return { milestone: candidate, daysRemaining };
}

export async function dispatchPendingTrialReminders(): Promise<{
  checked: number;
  sent: number;
  details: Array<{ dealershipId: string; email: string; milestone: TrialReminderMilestone; mode: string }>;
}> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { checked: 0, sent: 0, details: [] };
  }

  const { data: dealers } = await admin
    .from("dealerships")
    .select("*")
    .eq("subscription_status", "trialing");

  const list = (dealers || []) as Array<Record<string, unknown>>;
  const details: Array<{ dealershipId: string; email: string; milestone: TrialReminderMilestone; mode: string }> = [];

  for (const d of list) {
    const dealershipId = String(d.id);
    const dealershipName = String(d.name || "Dealership");
    const email = String(d.email || "");
    if (!email) continue;

    const flags = (d.feature_flags && typeof d.feature_flags === "object" ? d.feature_flags : {}) as Record<
      string,
      unknown
    >;
    const alreadySent = Array.isArray(flags.trial_reminders_sent)
      ? (flags.trial_reminders_sent as string[])
      : [];

    const { milestone, daysRemaining } = evaluateTrialReminderMilestone({
      trialEndsAt: typeof d.trial_ends_at === "string" ? d.trial_ends_at : null,
      alreadySent,
    });

    if (!milestone || daysRemaining === null) continue;

    const billingUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://carfire-australia.vercel.app"}/admin/billing`;
    const subject =
      daysRemaining <= 1
        ? `Final Day: Your Carfire 14-day free trial ends tomorrow (${dealershipName})`
        : `Carfire Trial Reminder: ${daysRemaining} days remaining (${dealershipName})`;

    const res = await sendTransactionalEmail({
      toEmail: email,
      toName: dealershipName,
      subject,
      textContent: `Hi ${dealershipName},\n\nYour 14-day Carfire Australia free trial has ${daysRemaining} day(s) remaining.\n\nKeep your live storefront, custom domain, and CRM pipeline uninterrupted by choosing a plan in Admin -> Billing:\n${billingUrl}\n\nThank you,\nCarfire Australia`,
    });

    if (res.success) {
      const nextSent = [...alreadySent, milestone];
      await admin
        .from("dealerships")
        .update({ feature_flags: { ...flags, trial_reminders_sent: nextSent } })
        .eq("id", dealershipId);

      details.push({ dealershipId, email, milestone, mode: res.mode });
    }
  }

  return { checked: list.length, sent: details.length, details };
}
