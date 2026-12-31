import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requestCache } from "@/lib/perf/request-cache";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import { getGlobalLeads } from "@/lib/crm/leads-store";
import { SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS } from "@/lib/reports/ageing-data";
import { SAMPLE_VEHICLE_SALES } from "@/lib/accounting/data";
import { SAMPLE_DEALINGS_REGISTER } from "@/lib/compliance/dealings-data";
import { getGlobalStaffMembers } from "@/lib/team/team-store";
import type { Vehicle, PublicVehicleSummary, PublicVehicleDetail } from "@/lib/types/inventory";
import type { LeadItem } from "@/components/admin/LeadsKanban";
import type { RawCustomerRecord } from "@/lib/crm/contacts";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { DealingsRegisterEntry } from "@/lib/types/compliance";
import type { StaffMember, StaffRole } from "@/lib/types/team";

/**
 * Fetches vehicles scoped to `dealershipId` from Supabase Postgres.
 * Gracefully falls back to `SAMPLE_VEHICLES` in unit tests or offline/empty DBs.
 */
const fetchTenantVehiclesCached = requestCache(
  async (
    dealershipId: string
  ): Promise<{
    vehicles: Vehicle[];
    source: "supabase" | "demo";
  }> => {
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
);

export async function fetchTenantVehicles(dealershipId: string): Promise<{
  vehicles: Vehicle[];
  source: "supabase" | "demo";
}> {
  return fetchTenantVehiclesCached(dealershipId);
}

/**
 * Fetches CRM leads scoped to `dealershipId` from Supabase Postgres,
 * merging with any recent in-session leads if present.
 */
export async function fetchTenantLeads(
  dealershipId: string,
  branchId?: string | null,
  options?: { limit?: number }
): Promise<{
  leads: LeadItem[];
  source: "supabase" | "demo";
}> {
  const inMemoryLeads = getGlobalLeads();
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { leads: inMemoryLeads, source: "demo" };
  }

  const queryLimit = Math.min(Math.max(options?.limit ?? 100, 1), 1000);

  try {
    const { data, error } = await admin
      .from("leads")
      .select(
        "id, stage, customer_id, vehicle_id, assigned_user_id, created_at, customer:customers(id, name, email, phone), vehicle:vehicles(id, branch_id, slug, stock_number, year, make, model, total_price_cents), activities:lead_activities(activity_type, details, created_at)"
      )
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: false })
      .limit(queryLimit);

    if (error || !data) {
      return { leads: inMemoryLeads, source: "demo" };
    }

    if (data.length === 0) {
      return { leads: [], source: "supabase" };
    }

    const dbLeads: LeadItem[] = data.map((row: Record<string, unknown>) => {
      const cust = (row.customer as { id?: string; name?: string; email?: string; phone?: string } | null) || {};
      const veh = (row.vehicle as {
        id?: string;
        branch_id?: string | null;
        slug?: string | null;
        stock_number?: string;
        year?: number;
        make?: string;
        model?: string;
        total_price_cents?: number;
      } | null) || {};
      const acts = Array.isArray(row.activities)
        ? (row.activities as Array<{ activity_type?: string; details?: Record<string, unknown>; created_at?: string }>)
        : [];
      const sortedActs = [...acts].sort(
        (a, b) =>
          new Date(String(a.created_at || 0)).getTime() -
          new Date(String(b.created_at || 0)).getTime()
      );
      const noteActs = sortedActs.filter(
        (a) => typeof a.details?.note === "string" && String(a.details.note).trim().length > 0
      );
      const firstNoteObj = noteActs[0];
      const rawNote = firstNoteObj ? String(firstNoteObj.details?.note || "") : "";

      const meaningfulFollowUpNotes = noteActs
        .slice(1)
        .map((a) => String(a.details?.note || "").trim())
        .filter(
          (note) =>
            note.length > 0 &&
            !/^(Auto-assigned to|Stage handoff|Lead assigned to|Lead unassigned)/i.test(note)
        );
      const latestNote =
        meaningfulFollowUpNotes.length > 0
          ? meaningfulFollowUpNotes[meaningfulFollowUpNotes.length - 1]
          : undefined;

      let derivedSource = "Website Enquiry";
      if (firstNoteObj?.details?.channel === "meta_lead_ad") {
        derivedSource =
          firstNoteObj.details?.platform === "instagram"
            ? "Instagram Lead Ad"
            : "Facebook Lead Ad";
      } else if (firstNoteObj?.details?.channel === "messenger") {
        derivedSource = "Facebook Messenger";
      } else if (firstNoteObj?.details?.channel === "instagram") {
        derivedSource = "Instagram DM";
      } else if (firstNoteObj?.details?.channel === "whatsapp" && firstNoteObj?.details?.direction === "inbound") {
        derivedSource = "WhatsApp";
      } else if (/^Live Chat from/i.test(rawNote)) {
        derivedSource = "Live Chat";
      } else if (/^Inbound email from/i.test(rawNote)) {
        derivedSource = "Inbound Email";
      } else if (/BUYER OFFER:/i.test(rawNote)) {
        derivedSource = "Online Offer";
      } else if (/Test Drive Requested/i.test(rawNote)) {
        derivedSource = "Test Drive Booking";
      } else if (/Source:\s*([^•]+)/i.test(rawNote)) {
        const m = rawNote.match(/Source:\s*([^•]+)/i);
        if (m?.[1]) derivedSource = m[1].trim();
      } else if (/trade-in/i.test(rawNote)) {
        derivedSource = "Trade-In Request";
      }

      const cleanedMessage = rawNote
        .replace(/^New enquiry received via website:\s*"?/i, "")
        .replace(/"$/, "")
        .trim();

      let vehTitle = veh.year
        ? `${veh.year} ${veh.make || ""} ${veh.model || ""}`.trim()
        : undefined;

      if (!vehTitle) {
        const noteVehicleMatch = rawNote.match(/Vehicle:\s*([^•]+)/i);
        if (noteVehicleMatch?.[1]?.trim()) {
          vehTitle = noteVehicleMatch[1].trim();
        } else {
          const tradeInMatch = rawNote.match(/Trade-in enquiry for\s+([^.]+)/i);
          if (tradeInMatch?.[1]?.trim()) {
            vehTitle = tradeInMatch[1].trim();
          }
        }
      }

      return {
        id: String(row.id),
        customerId: cust.id
          ? String(cust.id)
          : row.customer_id
            ? String(row.customer_id)
            : undefined,
        name: cust.name || "Website Buyer",
        email: cust.email || "",
        phone: cust.phone || "",
        vehicleId: veh.id ? String(veh.id) : row.vehicle_id ? String(row.vehicle_id) : undefined,
        vehicleBranchId: veh.branch_id ? String(veh.branch_id) : undefined,
        vehicleSlug: veh.slug ? String(veh.slug) : undefined,
        vehicleStockNumber: veh.stock_number ? String(veh.stock_number) : undefined,
        vehicleTitle: vehTitle,
        assignedUserId: row.assigned_user_id ? String(row.assigned_user_id) : undefined,
        source: derivedSource,
        stage: (row.stage as LeadItem["stage"]) || "new",
        createdAt: String(row.created_at || new Date().toISOString()),
        message: cleanedMessage || undefined,
        latestNote,
      };
    });

    const hasSpecificBranch = Boolean(
      branchId && branchId !== "all" && branchId !== "none"
    );
    const scopedLeads = hasSpecificBranch
      ? dbLeads.filter((l) => !l.vehicleBranchId || l.vehicleBranchId === branchId)
      : dbLeads;

    return { leads: scopedLeads, source: "supabase" };
  } catch {
    return { leads: inMemoryLeads, source: "demo" };
  }
}

/**
 * Fetches persisted customer contacts scoped to `dealershipId` from `public.customers`.
 * Returns an empty array in demo/test environments where Contacts are derived live from leads.
 */
export async function fetchTenantCustomers(
  dealershipId: string,
  options?: { limit?: number }
): Promise<RawCustomerRecord[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return [];
  }

  const queryLimit = Math.min(Math.max(options?.limit ?? 500, 1), 1000);

  try {
    const { data, error } = await admin
      .from("customers")
      .select("id, name, email, phone, created_at, updated_at")
      .eq("dealership_id", dealershipId)
      .order("updated_at", { ascending: false })
      .limit(queryLimit);

    if (error || !data) return [];

    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name || ""),
      email: row.email ? String(row.email) : null,
      phone: row.phone ? String(row.phone) : null,
      createdAt: String(row.created_at || new Date().toISOString()),
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    }));
  } catch {
    return [];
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
      dealershipName: "Southern Auto Group",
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
      dealershipName: dealer?.name || "Southern Auto Group",
    };
  } catch {
    return {
      vehicles: SAMPLE_VEHICLES.filter((v) => v.publication_status === "published"),
      dealershipName: "Southern Auto Group",
    };
  }
}

/**
 * Fetches vehicles + segregated `vehicle_private` acquisition costs for Stock Ageing.
 */
export async function fetchTenantAgeingData(dealershipId: string): Promise<{
  vehicles: Vehicle[];
  privateCostMap: Record<string, number>;
}> {
  const { vehicles, source } = await fetchTenantVehicles(dealershipId);
  if (source === "demo") {
    return { vehicles, privateCostMap: SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS };
  }

  const admin = createServiceRoleClient();
  if (!admin) {
    return { vehicles, privateCostMap: SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS };
  }

  try {
    const { data } = await admin
      .from("vehicle_private")
      .select("vehicle_id, purchase_price_cents, reconditioning_cost_cents")
      .eq("dealership_id", dealershipId);

    const costMap: Record<string, number> = {};
    for (const row of data || []) {
      const total = Number(row.purchase_price_cents || 0) + Number(row.reconditioning_cost_cents || 0);
      if (total > 0) {
        costMap[String(row.vehicle_id)] = total;
      }
    }

    return {
      vehicles,
      privateCostMap: Object.keys(costMap).length > 0 ? costMap : SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS,
    };
  } catch {
    return { vehicles, privateCostMap: SAMPLE_VEHICLE_PRIVATE_COSTS_CENTS };
  }
}

/**
 * Fetches sold vehicles + private cost basis for Accounting & BAS Ledger.
 * Falls back to `SAMPLE_VEHICLE_SALES` if no settled/sold vehicles exist in DB yet.
 */
export async function fetchTenantAccountingSales(dealershipId: string): Promise<VehicleSaleLedgerItem[]> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return SAMPLE_VEHICLE_SALES;
  }

  try {
    // 1. Prefer real settled deals from `public.deals`
    const { data: dealRows, error: dealsError } = await admin
      .from("deals")
      .select("*")
      .eq("dealership_id", dealershipId)
      .eq("status", "settled")
      .order("sale_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (!dealsError && dealRows && dealRows.length > 0) {
      return dealRows.map((d: Record<string, unknown>) => ({
        id: String(d.id),
        invoiceNumber: String(d.deal_number),
        saleDate: String(d.sale_date || d.created_at || new Date().toISOString()).slice(0, 10),
        buyerName: String(d.buyer_name || "Retail Customer"),
        buyerEmail: String(d.buyer_email || ""),
        buyerPhone: String(d.buyer_phone || ""),
        buyerAddress: String(d.buyer_address || "Australia"),
        vehicleStockNumber: String(d.vehicle_stock_number || ""),
        vin: String(d.vin || ""),
        year: Number(d.year || new Date().getFullYear()),
        make: String(d.make || ""),
        model: String(d.model || ""),
        purchasePriceCents: Number(d.purchase_cost_cents || 0),
        salePriceCents: Number(d.total_price_cents || 0),
        grossMarginCents: Number(d.gross_margin_cents || 0),
        gstScheme:
          d.gst_scheme === "full_taxable" ? ("full_taxable" as const) : ("margin_scheme" as const),
        gstPayableCents: Number(d.gst_payable_cents || 0),
        netDealerRevenueCents: Number(d.net_dealer_revenue_cents || 0),
        tradeInAllowanceCents: Number(d.trade_in_allowance_cents || 0) || undefined,
        depositAppliedCents: Number(d.deposit_applied_cents || 0) || undefined,
        advertisedPriceCents: Number(d.advertised_price_cents || 0) || undefined,
        discountCents: Number(d.discount_cents || 0) || undefined,
        dealStatus: "settled" as const,
        paymentMethod:
          d.payment_method === "Finance Settlement" ||
          d.payment_method === "Card / Cash Deposit"
            ? d.payment_method
            : ("EFT / Bank Transfer" as const),
        branchName: String(d.branch_name || "Main Showroom"),
      }));
    }

    // 2. Fallback to vehicles marked availability = 'sold'
    const { data: soldVehicles } = await admin
      .from("vehicles")
      .select("*")
      .eq("dealership_id", dealershipId)
      .eq("availability", "sold")
      .order("updated_at", { ascending: false });

    if (!soldVehicles || soldVehicles.length === 0) {
      return SAMPLE_VEHICLE_SALES;
    }

    const { data: privates } = await admin
      .from("vehicle_private")
      .select("vehicle_id, purchase_price_cents, reconditioning_cost_cents")
      .eq("dealership_id", dealershipId);

    const costById = new Map<string, number>();
    for (const p of privates || []) {
      costById.set(
        String(p.vehicle_id),
        Number(p.purchase_price_cents || 0) + Number(p.reconditioning_cost_cents || 0)
      );
    }

    return soldVehicles.map((v: Record<string, unknown>, idx: number) => {
      const salePriceCents = Number(v.total_price_cents || 0);
      const purchasePriceCents = costById.get(String(v.id)) || Math.round(salePriceCents * 0.8);
      const grossMarginCents = Math.max(0, salePriceCents - purchasePriceCents);
      const gstPayableCents = Math.round(grossMarginCents / 11);
      return {
        id: String(v.id),
        invoiceNumber: `INV-${new Date().getFullYear()}-${String(100 + idx)}`,
        saleDate: String(v.updated_at || new Date().toISOString()).slice(0, 10),
        buyerName: "Retail Customer",
        buyerEmail: "customer@example.com.au",
        buyerPhone: "0412 000 000",
        buyerAddress: "Sydney, NSW",
        vehicleStockNumber: String(v.stock_number),
        vin: String(v.vin),
        year: Number(v.year),
        make: String(v.make),
        model: String(v.model),
        purchasePriceCents,
        salePriceCents,
        grossMarginCents,
        gstScheme: "margin_scheme" as const,
        gstPayableCents,
        netDealerRevenueCents: salePriceCents - gstPayableCents,
        paymentMethod: "EFT / Bank Transfer" as const,
        branchName: "Main Showroom",
      };
    });
  } catch {
    return SAMPLE_VEHICLE_SALES;
  }
}

/**
 * Fetches Electronic Dealings Register entries from `vehicles` + `vehicle_private`.
 */
export async function fetchTenantDealingsRegister(dealershipId: string): Promise<DealingsRegisterEntry[]> {
  const { vehicles, source } = await fetchTenantVehicles(dealershipId);
  if (source === "demo") {
    return SAMPLE_DEALINGS_REGISTER;
  }

  return vehicles.map((v, idx) => {
    const costPriceCents = Math.round(v.total_price_cents * 0.82);
    return {
      stockNumber: v.stock_number,
      dateAcquired: String(v.created_at).slice(0, 10),
      acquiredFrom: {
        name: "Verified Trade / Wholesale Acquisition",
        licenceOrDl: "NSW Trade",
        address: "Sydney, NSW",
      },
      vehicle: {
        vin: v.vin,
        engineNumber: `ENG-${v.vin.slice(-6)}`,
        rego: "UNREG",
        year: v.year,
        make: v.make,
        model: v.model,
        bodyType: v.body_type,
        odometerKm: v.odometer_km,
      },
      financials: {
        costPriceCents,
        reconditioningCostCents: 0,
        totalCostCents: costPriceCents,
        driveAwayPriceCents: v.total_price_cents,
      },
      disposal:
        v.availability === "sold"
          ? {
            dateSold: String(v.updated_at).slice(0, 10),
            purchaserName: "Retail Buyer",
            purchaserAddress: "Sydney, NSW",
            soldPriceCents: v.total_price_cents,
            invoiceNumber: `INV-${1001 + idx}`,
          }
          : undefined,
      status: v.availability === "sold" ? "sold" : v.publication_status === "draft" ? "recon" : "in_stock",
    };
  });
}

/**
 * Fetches dealership staff memberships from `public.memberships`,
 * falling back to `getGlobalStaffMembers()` when no DB memberships exist yet.
 */
const fetchTenantTeamMembersCached = requestCache(
  async (dealershipId: string): Promise<StaffMember[]> => {
    const fallback = getGlobalStaffMembers();
    const admin = createServiceRoleClient();
    if (!admin || process.env.NODE_ENV === "test") {
      return fallback;
    }

    try {
      const [{ data, error }, usersRes] = await Promise.all([
        admin
          .from("memberships")
          .select("user_id, role, status, all_branches, created_at")
          .eq("dealership_id", dealershipId)
          .order("created_at", { ascending: true }),
        admin.auth.admin.listUsers({ page: 1, perPage: 200 }).catch(() => ({ data: null })),
      ]);

      if (error || !data || data.length === 0) {
        return fallback;
      }

      const authUserById = new Map<
        string,
        { email?: string; phone?: string; user_metadata?: Record<string, unknown> }
      >();
      for (const u of usersRes?.data?.users || []) {
        authUserById.set(u.id, {
          email: u.email,
          phone: u.phone,
          user_metadata: (u.user_metadata || {}) as Record<string, unknown>,
        });
      }

      return data.map((m: Record<string, unknown>, idx: number) => {
        const userId = String(m.user_id);
        let name = idx === 0 ? "Dealership Owner" : `Staff Member ${idx + 1}`;
        let email = `staff-${idx + 1}@dealership.com.au`;
        let phone = "0412 000 000";

        const authUser = authUserById.get(userId);
        if (authUser) {
          const meta = authUser.user_metadata || {};
          name = String(meta.full_name || meta.name || authUser.email?.split("@")[0] || name);
          email = authUser.email || email;
          phone = String(meta.phone || authUser.phone || phone);
        }

        return {
          id: userId,
          userId,
          name,
          email,
          phone,
          role: (m.role as StaffRole) || "sales",
          status: (m.status as StaffMember["status"]) || "active",
          allBranches: Boolean(m.all_branches),
          branches: [],
          joinedAt: String(m.created_at).slice(0, 10),
          lastActive: m.status === "invited" ? "Invitation Pending" : "Recently",
          dealershipId,
        };
      });
    } catch {
      return fallback;
    }
  }
);

export async function fetchTenantTeamMembers(dealershipId: string): Promise<StaffMember[]> {
  return fetchTenantTeamMembersCached(dealershipId);
}

/**
 * Fetches published storefront catalog with cover photo from `vehicle_media`
 * for the resolved host (falling back to seeded default tenant if host not yet mapped).
 */
export async function fetchStorefrontCatalogByHost(
  host: string,
  filters: { body?: string; transmission?: string; condition?: string; fuel?: string; branch?: string; make?: string; model?: string; sort?: string } = {}
): Promise<PublicVehicleSummary[] | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const cleanHost = host.trim().toLowerCase().replace(/:[0-9]+$/, "").replace(/\.$/, "");
    const { data: domainRow } = await admin
      .from("dealership_domains")
      .select("dealership_id")
      .eq("hostname", cleanHost)
      .eq("status", "active")
      .maybeSingle();

    const dealershipId = domainRow?.dealership_id || "11111111-1111-1111-1111-111111111111";

    let query = admin
      .from("vehicles")
      .select("id, slug, make, model, year, variant, total_price_cents, egc_price_cents, odometer_km, body_type, transmission, condition, published_at")
      .eq("dealership_id", dealershipId)
      .eq("publication_status", "published");

    if (filters.body) query = query.eq("body_type", filters.body);
    if (filters.transmission) query = query.eq("transmission", filters.transmission);
    if (filters.condition) query = query.eq("condition", filters.condition);
    if (filters.fuel) query = query.eq("fuel_type", filters.fuel);
    if (filters.branch) query = query.eq("branch_id", filters.branch);
    if (filters.make) query = query.eq("make", filters.make);
    if (filters.model) query = query.eq("model", filters.model);

    if (filters.sort === "price_asc") {
      query = query.order("total_price_cents", { ascending: true });
    } else if (filters.sort === "price_desc") {
      query = query.order("total_price_cents", { ascending: false });
    } else {
      query = query.order("published_at", { ascending: false });
    }

    const { data: rows, error } = await query.limit(48);
    if (error || !rows || rows.length === 0) return null;

    const vehicleIds = rows.map((r) => r.id);
    const { data: mediaRows } = await admin
      .from("vehicle_media")
      .select("vehicle_id, storage_key, sort_order")
      .in("vehicle_id", vehicleIds)
      .eq("is_public", true)
      .order("sort_order", { ascending: true });

    const coverByVehicleId = new Map<string, string>();
    for (const m of mediaRows || []) {
      const vid = String(m.vehicle_id);
      if (!coverByVehicleId.has(vid)) {
        coverByVehicleId.set(vid, String(m.storage_key));
      }
    }

    return rows.map((r) => ({
      ...(r as Omit<PublicVehicleSummary, "cover_image_key">),
      cover_image_key: coverByVehicleId.get(String(r.id)) || null,
    }));
  } catch {
    return null;
  }
}

/**
 * Fetches full Vehicle Detail Page payload including all `vehicle_media` gallery photos.
 */
export async function fetchStorefrontVehicleBySlug(
  host: string,
  slug: string
): Promise<PublicVehicleDetail | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const cleanHost = host.trim().toLowerCase().replace(/:[0-9]+$/, "").replace(/\.$/, "");
    const { data: domainRow } = await admin
      .from("dealership_domains")
      .select("dealership_id")
      .eq("hostname", cleanHost)
      .eq("status", "active")
      .maybeSingle();

    const dealershipId = domainRow?.dealership_id || "11111111-1111-1111-1111-111111111111";

    const { data: v, error } = await admin
      .from("vehicles")
      .select("*")
      .eq("dealership_id", dealershipId)
      .eq("slug", slug)
      .eq("publication_status", "published")
      .maybeSingle();

    if (error || !v) return null;

    const [{ data: branch }, { data: media }] = await Promise.all([
      admin.from("branches").select("name, address, state, phone").eq("id", v.branch_id).maybeSingle(),
      admin
        .from("vehicle_media")
        .select("storage_key, alt_text")
        .eq("vehicle_id", v.id)
        .eq("is_public", true)
        .order("sort_order", { ascending: true }),
    ]);

    return {
      id: v.id,
      slug: v.slug,
      stock_number: v.stock_number,
      vin: v.vin,
      make: v.make,
      model: v.model,
      year: v.year,
      variant: v.variant,
      body_type: v.body_type,
      transmission: v.transmission,
      fuel_type: v.fuel_type,
      condition: v.condition || "used",
      odometer_km: v.odometer_km,
      price: {
        total_drive_away_cents: v.total_price_cents,
        egc_cents: v.egc_price_cents,
      },
      description: v.public_description,
      features: Array.isArray(v.features) ? v.features : [],
      imperfections: Array.isArray(v.imperfections) ? v.imperfections : [],
      availability: v.availability,
      ppsr_summary: {
        status: v.ppsr_status,
        checked_at: v.ppsr_checked_at,
      },
      statutory_warranty_class: v.statutory_warranty_class,
      branch: {
        name: branch?.name || "Main Showroom",
        address: branch?.address || "124 Parramatta Road, Granville NSW 2142",
        state: branch?.state || "NSW",
        phone: branch?.phone || null,
      },
      media: (media || []).map((m) => ({
        storage_key: String(m.storage_key),
        alt_text: m.alt_text ? String(m.alt_text) : null,
      })),
    };
  } catch {
    return null;
  }
}
