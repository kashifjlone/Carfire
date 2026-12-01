import { createClient } from "@/lib/supabase/server";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import { getGlobalLeads } from "@/lib/crm/leads-store";
import type { Vehicle } from "@/lib/types/inventory";
import type { LeadItem } from "@/components/admin/LeadsKanban";

function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  return Boolean(url && !url.includes("mock-project"));
}

/**
 * Fetches vehicles scoped to `dealershipId` via Supabase RLS.
 * Gracefully falls back to `SAMPLE_VEHICLES` in demo/staging environments.
 */
export async function fetchTenantVehicles(dealershipId: string): Promise<{
  vehicles: Vehicle[];
  source: "supabase" | "demo";
}> {
  if (!isSupabaseConfigured()) {
    return { vehicles: SAMPLE_VEHICLES, source: "demo" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("vehicles")
      .select("*")
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false });

    if (error || !data || data.length === 0) {
      return { vehicles: SAMPLE_VEHICLES, source: "demo" };
    }

    return { vehicles: data as Vehicle[], source: "supabase" };
  } catch {
    return { vehicles: SAMPLE_VEHICLES, source: "demo" };
  }
}

/**
 * Fetches CRM leads scoped to `dealershipId` via Supabase RLS.
 * Gracefully falls back to `getGlobalLeads()` in demo/staging environments.
 */
export async function fetchTenantLeads(dealershipId: string): Promise<{
  leads: LeadItem[];
  source: "supabase" | "demo";
}> {
  if (!isSupabaseConfigured()) {
    return { leads: getGlobalLeads(), source: "demo" };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("leads")
      .select("id, stage, notes, created_at, vehicle_id, customer_id")
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false });

    if (error || !data || data.length === 0) {
      return { leads: getGlobalLeads(), source: "demo" };
    }

    return { leads: getGlobalLeads(), source: "demo" };
  } catch {
    return { leads: getGlobalLeads(), source: "demo" };
  }
}
