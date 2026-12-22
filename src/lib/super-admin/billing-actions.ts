"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { sendTransactionalEmail } from "@/lib/notifications/email";

export interface SaasPaymentRecord {
  id: string;
  dealershipId: string;
  dealershipName?: string;
  amountCents: number;
  currency: string;
  paymentMethod: "bank_transfer" | "stripe" | "cash" | "other";
  referenceNumber: string;
  periodDays: number;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

const globalForPayments = globalThis as unknown as {
  saasPaymentsStore?: SaasPaymentRecord[];
};

function getPaymentStore(): SaasPaymentRecord[] {
  if (!globalForPayments.saasPaymentsStore) {
    globalForPayments.saasPaymentsStore = [
      {
        id: "pay-seed-1",
        dealershipId: "11111111-1111-1111-1111-111111111111",
        dealershipName: "Southern Auto Group",
        amountCents: 19900,
        currency: "AUD",
        paymentMethod: "bank_transfer",
        referenceNumber: "EFT-2026-SAG01",
        periodDays: 30,
        notes: "Pilot monthly bank transfer",
        recordedBy: "superadmin@carfire.com.au",
        createdAt: "2026-12-01T01:00:00Z",
      },
    ];
  }
  return globalForPayments.saasPaymentsStore;
}

export async function listSaasPaymentsAction(): Promise<SaasPaymentRecord[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("saas_payments")
        .select("*, dealership:dealerships(name)")
        .order("created_at", { ascending: false })
        .limit(50);

      if (!error && data) {
        return data.map((r: Record<string, unknown>) => ({
          id: String(r.id),
          dealershipId: String(r.dealership_id),
          dealershipName:
            ((r.dealership as { name?: string } | null)?.name as string) || undefined,
          amountCents: Number(r.amount_cents) || 0,
          currency: String(r.currency || "AUD"),
          paymentMethod:
            (r.payment_method as SaasPaymentRecord["paymentMethod"]) || "bank_transfer",
          referenceNumber: String(r.reference_number || ""),
          periodDays: Number(r.period_days) || 30,
          notes: String(r.notes || ""),
          recordedBy: String(r.recorded_by || ""),
          createdAt: String(r.created_at),
        }));
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return [...getPaymentStore()];
}

const RecordPaymentSchema = z.object({
  dealershipId: z.string().min(1),
  dealershipName: z.string().optional(),
  amountCents: z.number().int().min(0).max(50_000_000),
  paymentMethod: z.enum(["bank_transfer", "stripe", "cash", "other"]).default("bank_transfer"),
  referenceNumber: z.string().trim().max(80).optional().default(""),
  periodDays: z.number().int().min(1).max(3650).default(30),
  notes: z.string().trim().max(300).optional().default(""),
});

export async function recordSaasPaymentAction(rawInput: unknown): Promise<{
  success: boolean;
  payment?: SaasPaymentRecord;
  subscriptionEndsAt?: string;
  error?: string;
}> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const parsed = RecordPaymentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid payment payload",
    };
  }

  const data = parsed.data;
  const now = Date.now();
  let newEndIso = new Date(now + data.periodDays * 86400_000).toISOString();

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data: dealer } = await admin
        .from("dealerships")
        .select("name, subscription_ends_at")
        .eq("id", data.dealershipId)
        .maybeSingle();

      const existingEndMs = dealer?.subscription_ends_at
        ? new Date(String(dealer.subscription_ends_at)).getTime()
        : 0;
      const baseMs = Math.max(now, Number.isNaN(existingEndMs) ? 0 : existingEndMs);
      newEndIso = new Date(baseMs + data.periodDays * 86400_000).toISOString();

      const { data: inserted, error: insertErr } = await admin
        .from("saas_payments")
        .insert({
          dealership_id: data.dealershipId,
          amount_cents: data.amountCents,
          currency: "AUD",
          payment_method: data.paymentMethod,
          reference_number: data.referenceNumber,
          period_days: data.periodDays,
          notes: data.notes,
          recorded_by: auth.email,
        })
        .select("*")
        .single();

      if (insertErr) {
        return { success: false, error: insertErr.message };
      }

      await admin
        .from("dealerships")
        .update({
          subscription_status: "active",
          subscription_ends_at: newEndIso,
        })
        .eq("id", data.dealershipId);

      try {
        await admin.from("audit_logs").insert({
          dealership_id: data.dealershipId,
          actor_id: auth.userId,
          action: "super_admin_payment_recorded",
          resource_type: "saas_payments",
          resource_id: String(inserted.id),
          metadata: {
            actor_role: "super_admin",
            amount_cents: data.amountCents,
            payment_method: data.paymentMethod,
            period_days: data.periodDays,
            subscription_ends_at: newEndIso,
          },
        });
      } catch {
        // Non-blocking audit
      }

      try {
        revalidatePath("/super-admin");
        revalidatePath("/admin");
      } catch {
        // ignore
      }

      return {
        success: true,
        subscriptionEndsAt: newEndIso,
        payment: {
          id: String(inserted.id),
          dealershipId: data.dealershipId,
          dealershipName: (dealer?.name as string) || data.dealershipName,
          amountCents: data.amountCents,
          currency: "AUD",
          paymentMethod: data.paymentMethod,
          referenceNumber: data.referenceNumber,
          periodDays: data.periodDays,
          notes: data.notes,
          recordedBy: auth.email,
          createdAt: String(inserted.created_at),
        },
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to record payment",
      };
    }
  }

  const record: SaasPaymentRecord = {
    id: `pay-${Date.now()}`,
    dealershipId: data.dealershipId,
    dealershipName: data.dealershipName,
    amountCents: data.amountCents,
    currency: "AUD",
    paymentMethod: data.paymentMethod,
    referenceNumber: data.referenceNumber,
    periodDays: data.periodDays,
    notes: data.notes,
    recordedBy: auth.email,
    createdAt: new Date().toISOString(),
  };
  getPaymentStore().unshift(record);

  return { success: true, payment: record, subscriptionEndsAt: newEndIso };
}

const CommercialTermsSchema = z.object({
  dealershipId: z.string().min(1),
  negotiatedFeeCents: z.number().int().min(0).max(10_000_000).nullable(),
  billingCycle: z.enum(["monthly", "quarterly", "annual", "custom"]),
  customMaxVehicles: z.number().int().min(1).max(10_000).nullable(),
  customMaxBranches: z.number().int().min(1).max(500).nullable().optional(),
});

export async function updateDealerCommercialTermsAction(rawInput: unknown): Promise<{
  success: boolean;
  error?: string;
}> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const parsed = CommercialTermsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid commercial terms",
    };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { error } = await admin
      .from("dealerships")
      .update({
        negotiated_fee_cents: parsed.data.negotiatedFeeCents,
        billing_cycle: parsed.data.billingCycle,
        custom_max_vehicles: parsed.data.customMaxVehicles,
        custom_max_branches: parsed.data.customMaxBranches ?? null,
      })
      .eq("id", parsed.data.dealershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    try {
      revalidatePath("/super-admin");
    } catch {
      // ignore
    }
  }

  return { success: true };
}

const CreateDealershipSchema = z.object({
  name: z.string().trim().min(2).max(100),
  abn: z.string().trim().min(9).max(20),
  email: z.string().email(),
  phone: z.string().trim().min(8).max(25),
  ownerName: z.string().trim().max(80).optional().default(""),
  ownerPassword: z
    .string()
    .trim()
    .refine((val) => val.length === 0 || val.length >= 6, {
      message: "Owner initial password must be at least 6 characters.",
    })
    .optional()
    .default(""),
  state: z.enum(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"]).default("NSW"),
  planId: z.enum(["plan_starter", "plan_growth", "plan_scale"]).default("plan_starter"),
  negotiatedFeeCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
  billingCycle: z.enum(["monthly", "quarterly", "annual", "custom"]).default("monthly"),
  trialDays: z.number().int().min(0).max(90).default(14),
});

export async function createDealershipBySuperAdminAction(rawInput: unknown): Promise<{
  success: boolean;
  dealershipId?: string;
  ownerAccountCreated?: boolean;
  error?: string;
}> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const parsed = CreateDealershipSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid dealership details",
    };
  }

  const d = parsed.data;
  const slug = d.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  const trialEndsAt = new Date(Date.now() + d.trialDays * 86400_000).toISOString();

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: dealer, error: dealerErr } = await admin
      .from("dealerships")
      .insert({
        name: d.name,
        legal_entity_name: `${d.name} Pty Ltd`,
        slug: `${slug}-${Date.now().toString().slice(-4)}`,
        abn: d.abn.replace(/\s+/g, ""),
        phone: d.phone,
        email: d.email,
        plan_id: d.planId,
        subscription_status: d.trialDays > 0 ? "trialing" : "active",
        trial_ends_at: d.trialDays > 0 ? trialEndsAt : null,
        negotiated_fee_cents: d.negotiatedFeeCents ?? null,
        billing_cycle: d.billingCycle,
      })
      .select("id")
      .single();

    if (dealerErr || !dealer) {
      return { success: false, error: dealerErr?.message || "Failed to create dealership" };
    }

    await admin.from("branches").insert({
      dealership_id: dealer.id,
      name: "Main Showroom",
      address: "Main Yard",
      suburb: "Sydney",
      state: d.state,
      postcode: "2000",
      licence_number: "PENDING",
    });

    // Provision Dealership Owner login account + active owner membership if password provided
    let ownerAccountCreated = false;
    const normalizedOwnerEmail = d.email.toLowerCase().trim();
    if (d.ownerPassword && d.ownerPassword.length >= 6) {
      let ownerUserId: string | null = null;
      const ownerFullName = d.ownerName?.trim() || `${d.name} Owner`;

      const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
        email: normalizedOwnerEmail,
        password: d.ownerPassword,
        email_confirm: true,
        user_metadata: { full_name: ownerFullName, phone: d.phone },
      });

      if (createdUser?.user?.id) {
        ownerUserId = createdUser.user.id;
      } else if (userErr) {
        const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const existingUser = listRes?.users?.find(
          (u) => u.email?.toLowerCase() === normalizedOwnerEmail
        );
        if (existingUser?.id) {
          ownerUserId = existingUser.id;
          await admin.auth.admin.updateUserById(existingUser.id, {
            password: d.ownerPassword,
            email_confirm: true,
            user_metadata: { full_name: ownerFullName, phone: d.phone },
          });
        }
      }

      if (ownerUserId) {
        const { error: memErr } = await admin.from("memberships").upsert(
          {
            user_id: ownerUserId,
            dealership_id: dealer.id,
            role: "owner",
            status: "active",
            all_branches: true,
          },
          { onConflict: "user_id,dealership_id" }
        );
        if (!memErr) {
          ownerAccountCreated = true;
        }
      }
    }

    await sendTransactionalEmail({
      toEmail: normalizedOwnerEmail,
      toName: d.ownerName?.trim() || d.name,
      subject: `Welcome to Carfire Australia — Your ${d.name} Workspace is Ready`,
      textContent: `Hi ${d.ownerName?.trim() || d.name},\n\nYour Carfire dealership workspace has been provisioned by our Australian onboarding team.\nSign in at /login using ${normalizedOwnerEmail}.\n`,
    });

    try {
      revalidatePath("/super-admin");
    } catch {
      // ignore
    }

    return { success: true, dealershipId: String(dealer.id), ownerAccountCreated };
  }

  return { success: true, dealershipId: `dealer-test-${Date.now()}` };
}
