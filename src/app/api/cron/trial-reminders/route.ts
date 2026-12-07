import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { dispatchPendingTrialReminders } from "@/lib/billing/trial-reminders";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    const result = await dispatchPendingTrialReminders();
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  }

  const adminAuth = await requirePlatformAdmin();
  if (!adminAuth.authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await dispatchPendingTrialReminders();
  return NextResponse.json({ ok: true, ...result }, { status: 200 });
}
