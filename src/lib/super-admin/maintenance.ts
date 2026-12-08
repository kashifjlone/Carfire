"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";

export interface MaintenanceState {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

const globalForMaintenance = globalThis as unknown as {
  carfireMaintenance?: MaintenanceState;
};

function getStore(): MaintenanceState {
  if (!globalForMaintenance.carfireMaintenance) {
    globalForMaintenance.carfireMaintenance = {
      enabled: false,
      message: "Carfire is undergoing scheduled platform maintenance. We will be back shortly.",
      updatedAt: null,
      updatedBy: null,
    };
  }
  return globalForMaintenance.carfireMaintenance;
}

export async function getMaintenanceState(): Promise<MaintenanceState> {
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
    message:
      params.message?.trim() ||
      "Carfire is undergoing scheduled platform maintenance. We will be back shortly.",
    updatedAt: new Date().toISOString(),
    updatedBy: auth.email,
  };
  globalForMaintenance.carfireMaintenance = next;

  try {
    revalidatePath("/admin");
    revalidatePath("/super-admin");
  } catch {
    // Non-blocking in tests
  }

  return { success: true, state: next };
}
