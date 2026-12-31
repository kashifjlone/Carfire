"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import { getMetaSocialSuiteAccess } from "@/lib/billing/entitlements";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  saveWhatsAppConnection,
  type WhatsAppConnectionSummary,
} from "@/lib/whatsapp/service";

const ConnectWhatsAppSchema = z.object({
  wabaId: z
    .string()
    .trim()
    .regex(/^\d{6,30}$/, "WhatsApp Business Account ID (WABA ID) must be numeric."),
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^\d{6,30}$/, "Phone Number ID must be numeric."),
  accessToken: z
    .string()
    .trim()
    .min(20, "Please paste your Permanent System User Access Token from Meta."),
});

export async function connectWhatsAppCloudAction(rawInput: {
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
}): Promise<{
  success: boolean;
  connection?: WhatsAppConnectionSummary;
  error?: string;
}> {
  const parsed = ConnectWhatsAppSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid WhatsApp credentials.",
    };
  }

  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      error: "Changes are disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(
    ["owner", "admin", "manager"],
    ctx.dealershipId
  );
  if (!rbac.authorized) {
    return {
      success: false,
      error:
        rbac.error ||
        "Only Owners, Admins, or Managers can connect WhatsApp Business API.",
    };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return {
      success: false,
      error:
        access.reason ||
        "Meta Social Suite (including WhatsApp Business API) requires the Growth or Scale plan.",
    };
  }

  const saved = await saveWhatsAppConnection({
    dealershipId: ctx.dealershipId,
    userId: ctx.userId,
    wabaId: parsed.data.wabaId,
    phoneNumberId: parsed.data.phoneNumberId,
    accessToken: parsed.data.accessToken,
  });

  if (saved.success) {
    revalidatePath("/admin/marketing/social");
    revalidatePath("/admin/leads");
  }
  return saved;
}

export async function toggleWhatsAppMessagingAction(enabled: boolean): Promise<{
  success: boolean;
  error?: string;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      error: "Changes are disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(
    ["owner", "admin", "manager"],
    ctx.dealershipId
  );
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const access = await getMetaSocialSuiteAccess(ctx.dealershipId);
  if (!access.enabled) {
    return {
      success: false,
      error: access.reason || "Meta Social Suite is not enabled on your plan.",
    };
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const { error } = await admin
    .from("whatsapp_connections")
    .update({
      messaging_enabled: Boolean(enabled),
      updated_at: new Date().toISOString(),
    })
    .eq("dealership_id", ctx.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/marketing/social");
  revalidatePath("/admin/leads");
  return { success: true };
}

export async function disconnectWhatsAppCloudAction(): Promise<{
  success: boolean;
  error?: string;
}> {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || ctx.isSupportView) {
    return {
      success: false,
      error: "Changes are disabled in Read-Only Support View.",
    };
  }

  const rbac = await requireTenantRole(
    ["owner", "admin", "manager"],
    ctx.dealershipId
  );
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return { success: false, error: "Database service unavailable." };
  }

  const { error } = await admin
    .from("whatsapp_connections")
    .delete()
    .eq("dealership_id", ctx.dealershipId);

  if (error) {
    return { success: false, error: error.message };
  }

  try {
    await admin.from("audit_logs").insert({
      dealership_id: ctx.dealershipId,
      actor_id: /^[0-9a-f-]{36}$/i.test(ctx.userId) ? ctx.userId : null,
      action: "whatsapp_cloud_disconnected",
      resource_type: "whatsapp_connections",
    });
  } catch {
    // Non-blocking audit log
  }

  revalidatePath("/admin/marketing/social");
  revalidatePath("/admin/leads");
  return { success: true };
}
