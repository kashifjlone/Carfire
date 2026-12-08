export interface SubscriptionNotice {
  severity: "warning" | "critical";
  title: string;
  message: string;
  ctaLabel: string;
  ctaHref: string;
}

export function buildSubscriptionNotice(input: {
  subscriptionStatus?: string | null;
  trialEndsAt?: string | null;
  planTier?: string | null;
  now?: Date;
}): SubscriptionNotice | null {
  const status = (input.subscriptionStatus || "active").toLowerCase();
  const plan = (input.planTier || "starter").toUpperCase();
  const now = input.now || new Date();

  if (status === "past_due" || status === "unpaid") {
    return {
      severity: "critical",
      title: "Payment Overdue",
      message: `Your ${plan} plan payment is past due. Please settle your invoice or confirm your bank transfer to avoid service interruption.`,
      ctaLabel: "Resolve Billing",
      ctaHref: "/admin/billing",
    };
  }

  if (status === "canceled" || status === "expired") {
    return {
      severity: "critical",
      title: "Subscription Expired",
      message: `Your ${plan} plan is inactive. New vehicle publishing and team invites are paused until your subscription is renewed.`,
      ctaLabel: "Reactivate Plan",
      ctaHref: "/admin/billing",
    };
  }

  if (status === "trialing" && input.trialEndsAt) {
    const endMs = new Date(input.trialEndsAt).getTime();
    if (!Number.isNaN(endMs)) {
      const diffDays = Math.ceil((endMs - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) {
        return {
          severity: "critical",
          title: "Free Trial Ended",
          message: `Your 14-day ${plan} trial has ended. Activate a paid plan or contact support to mark your bank transfer.`,
          ctaLabel: "Upgrade Now",
          ctaHref: "/admin/billing",
        };
      }
      if (diffDays <= 7) {
        return {
          severity: diffDays <= 2 ? "critical" : "warning",
          title: `Trial Ends in ${diffDays} Day${diffDays === 1 ? "" : "s"}`,
          message: `Your ${plan} trial ends soon. Upgrade before expiry to keep your storefront, leads, and custom domain live.`,
          ctaLabel: "Choose Plan",
          ctaHref: "/admin/billing",
        };
      }
    }
  }

  return null;
}
