import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import { getGlobalLeads } from "@/lib/crm/leads-store";
import type { Vehicle } from "@/lib/types/inventory";
import type { LeadItem } from "@/components/admin/LeadsKanban";

/**
 * Fetches vehicles scoped to `dealershipId` from Supabase Postgres.
 * Gracefully falls back to `SAMPLE_VEHICLES` in unit tests or offline/empty DBs.
 */
export async function fetchTenantVehicles(dealershipId: string): Promise<{
  vehicles: Vehicle[];
  source: "supabase" | "demo";
}> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { vehicles: SAMPLE_VEHICLES, source: "demo" };
  }

  try {
    const { data, error } = await admin
      .from("vehicles")
      .select("*")
      .eq("dealership_id", dealershipId)
      .order("stock_number", { ascending: true });

    if (error || !data || data.length === 0) {
      return { vehicles: SAMPLE_VEHICLES, source: "demo" };
    }

    return { vehicles: data as Vehicle[], source: "supabase" };
  } catch {
    return { vehicles: SAMPLE_VEHICLES, source: "demo" };
  }
}

/**
 * Fetches CRM leads scoped to `dealershipId` from Supabase Postgres,
 * merging with any recent in-session leads if present.
 */
export async function fetchTenantLeads(dealershipId: string): Promise<{
  leads: LeadItem[];
  source: "supabase" | "demo";
}> {
  const inMemoryLeads = getGlobalLeads();
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { leads: inMemoryLeads, source: "demo" };
  }

  try {
    const { data, error } = await admin
      .from("leads")
      .select("id, stage, created_at, customer:customers(name, email, phone), vehicle:vehicles(year, make, model)")
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !data || data.length === 0) {
      return { leads: inMemoryLeads, source: "demo" };
    }

    const dbLeads: LeadItem[] = data.map((row: Record<string, unknown>) => {
      const cust = (row.customer as { name?: string; email?: string; phone?: string } | null) || {};
      const veh = (row.vehicle as { year?: number; make?: string; model?: string } | null) || {};
      const vehTitle = veh.year ? `${veh.year} ${veh.make || ""} ${veh.model || ""}`.trim() : undefined;
      return {
        id: String(row.id),
        name: cust.name || "Website Buyer",
        email: cust.email || "",
        phone: cust.phone || "",
        vehicleTitle: vehTitle,
        source: "Website Enquiry",
        stage: (row.stage as LeadItem["stage"]) || "new",
        createdAt: new Date(String(row.created_at)).toLocaleDateString("en-AU"),
      };
    });

    // Keep any newly submitted in-session leads (e.g. trade-in E2E) alongside DB leads
    const existingIds = new Set(dbLeads.map((l) => l.id));
    const merged = [...inMemoryLeads.filter((l) => !existingIds.has(l.id)), ...dbLeads];
    return { leads: merged, source: "supabase" };
  } catch {
    return { leads: inMemoryLeads, source: "demo" };
  }
}

/**
 * Resolves tenant by request host and returns published vehicles for outbound feeds.
 */
export async function fetchPublishedVehiclesByHost(host: string): Promise<{
  vehicles: Vehicle[];
  dealershipName: string;
}> {
  const cleanHost = host.trim().toLowerCase().replace(/:[0-9]+$/, "").replace(/\.$/, "");
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return {
      vehicles: SAMPLE_VEHICLES.filter((v) => v.publication_status === "published"),
      dealershipName: "Peninsula Motor Group",
    };
  }

  try {
    const { data: domainRow } = await admin
      .from("dealership_domains")
      .select("dealership_id")
      .eq("hostname", cleanHost)
      .eq("status", "active")
      .maybeSingle();

    const dealershipId = domainRow?.dealership_id || "11111111-1111-1111-1111-111111111111";
    const { vehicles } = await fetchTenantVehicles(dealershipId);
    const { data: dealer } = await admin
      .from("dealerships")
      .select("name")
      .eq("id", dealershipId)
      .maybeSingle();

    return {
      vehicles: vehicles.filter((v) => v.publication_status === "published"),
      dealershipName: dealer?.name || "Peninsula Motor Group",
    };
  } catch {
    return {
      vehicles: SAMPLE_VEHICLES.filter((v) => v.publication_status === "published"),
      dealershipName: "Peninsula Motor Group",
    };
  }
}
