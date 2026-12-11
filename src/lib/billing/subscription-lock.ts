export interface SubscriptionLockResult {
  locked: boolean;
  reason?: string;
}

/**
 * Real-time subscription lock evaluation (inspired by SubscriptionCheckMiddleware).
 * Locks /admin operations (except /admin/billing) immediately when a trial or paid
 * period expires or when a dealership is canceled/suspended.
 */
export function evaluateSubscriptionLock(input: {
  subscriptionStatus?: string | null;
  trialEndsAt?: string | null;
  subscriptionEndsAt?: string | null;
  isSupportView?: boolean;
  now?: Date;
}): SubscriptionLockResult {
  if (input.isSupportView) {
    return { locked: false };
  }

  const status = (input.subscriptionStatus || "active").toLowerCase();
  const nowMs = (input.now || new Date()).getTime();

  if (status === "canceled" || status === "suspended" || status === "expired") {
    return {
      locked: true,
      reason:
        "Your dealership subscription is inactive or suspended. Please renew or contact Carfire support in Billing to unlock access.",
    };
  }

  if (status === "trialing" && input.trialEndsAt) {
    const trialEndMs = new Date(input.trialEndsAt).getTime();
    if (!Number.isNaN(trialEndMs) && trialEndMs <= nowMs) {
      return {
        locked: true,
        reason:
          "Your 14-day free trial has ended. Activate a paid plan or confirm your bank transfer in Billing to continue.",
      };
    }
  }

  if (status === "active" && input.subscriptionEndsAt) {
    const subEndMs = new Date(input.subscriptionEndsAt).getTime();
    if (!Number.isNaN(subEndMs) && subEndMs <= nowMs) {
      return {
        locked: true,
        reason:
          "Your paid subscription period has expired. Please settle your renewal invoice in Billing to unlock your workspace.",
      };
    }
  }

  return { locked: false };
}
