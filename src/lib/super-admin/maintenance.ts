"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export interface MaintenanceState {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

const DEFAULT_MAINTENANCE_MESSAGE =
  "Carfire is undergoing scheduled platform maintenance. We will be back shortly.";

const globalForMaintenance = globalThis as unknown as {
  carfireMaintenance?: MaintenanceState;
};

function getStore(): MaintenanceState {
  if (!globalForMaintenance.carfireMaintenance) {
    globalForMaintenance.carfireMaintenance = {
      enabled: false,
      message: DEFAULT_MAINTENANCE_MESSAGE,
      updatedAt: null,
      updatedBy: null,
    };
  }
  return globalForMaintenance.carfireMaintenance;
}

export async function getMaintenanceState(): Promise<MaintenanceState> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("platform_settings")
        .select("value, updated_by, updated_at")
        .eq("key", "maintenance_mode")
        .maybeSingle();

      if (!error && data?.value && typeof data.value === "object") {
        const val = data.value as { enabled?: boolean; message?: string };
        return {
          enabled: Boolean(val.enabled),
          message: val.message || DEFAULT_MAINTENANCE_MESSAGE,
          updatedAt: data.updated_at ? String(data.updated_at) : null,
          updatedBy: data.updated_by ? String(data.updated_by) : null,
        };
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return { ...getStore() };
}

export async function setMaintenanceModeAction(params: {
  enabled: boolean;
  message?: string;
}): Promise<{ success: boolean; state?: MaintenanceState; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const next: MaintenanceState = {
    enabled: Boolean(params.enabled),
    message: params.message?.trim() || DEFAULT_MAINTENANCE_MESSAGE,
    updatedAt: new Date().toISOString(),
    updatedBy: auth.email,
  };

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      await admin.from("platform_settings").upsert(
        {
          key: "maintenance_mode",
          value: { enabled: next.enabled, message: next.message },
          updated_by: auth.email,
          updated_at: next.updatedAt,
        },
        { onConflict: "key" }
      );
    } catch {
      // Fallback to in-memory
    }
  }

  globalForMaintenance.carfireMaintenance = next;

  try {
    revalidatePath("/admin");
    revalidatePath("/super-admin");
  } catch {
    // Non-blocking in tests
  }

  return { success: true, state: next };
}
