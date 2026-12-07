import { describe, expect, it } from "vitest";
import { evaluateTrialReminderMilestone } from "@/lib/billing/trial-reminders";

describe("Trial Expiry Reminder Milestones (7d / 3d / 1d)", () => {
  const now = new Date("2026-12-07T00:00:00Z").getTime();

  it("returns null when more than 7 days remain", () => {
    const res = evaluateTrialReminderMilestone({
      trialEndsAt: new Date(now + 10 * 86_400_000).toISOString(),
      nowMs: now,
    });
    expect(res.milestone).toBeNull();
    expect(res.daysRemaining).toBe(10);
  });

  it("triggers 7d, 3d, and 1d milestones and deduplicates already-sent reminders", () => {
    const sevenDays = evaluateTrialReminderMilestone({
      trialEndsAt: new Date(now + 7 * 86_400_000).toISOString(),
      nowMs: now,
    });
    expect(sevenDays.milestone).toBe("7d");

    const sevenDaysDup = evaluateTrialReminderMilestone({
      trialEndsAt: new Date(now + 7 * 86_400_000).toISOString(),
      alreadySent: ["7d"],
      nowMs: now,
    });
    expect(sevenDaysDup.milestone).toBeNull();

    const threeDays = evaluateTrialReminderMilestone({
      trialEndsAt: new Date(now + 3 * 86_400_000).toISOString(),
      alreadySent: ["7d"],
      nowMs: now,
    });
    expect(threeDays.milestone).toBe("3d");

    const oneDay = evaluateTrialReminderMilestone({
      trialEndsAt: new Date(now + 1 * 86_400_000).toISOString(),
      alreadySent: ["7d", "3d"],
      nowMs: now,
    });
    expect(oneDay.milestone).toBe("1d");
  });
});
