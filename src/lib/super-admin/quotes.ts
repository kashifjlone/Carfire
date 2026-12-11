"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export type QuoteLeadStatus = "new" | "contacted" | "converted" | "archived";

export interface PlatformQuoteLead {
  id: string;
  dealershipName: string;
  contactName: string;
  email: string;
  phone: string;
  state: string;
  stockSize: string;
  notes: string;
  status: QuoteLeadStatus;
  createdAt: string;
}

const globalForQuotes = globalThis as unknown as {
  platformQuotes?: PlatformQuoteLead[];
};

function getStore(): PlatformQuoteLead[] {
  if (!globalForQuotes.platformQuotes) {
    globalForQuotes.platformQuotes = [
      {
        id: "quote-seed-1",
        dealershipName: "Bayside Prestige Motors",
        contactName: "Daniel Brooks",
        email: "daniel@baysideprestige.com.au",
        phone: "0418 555 210",
        state: "VIC",
        stockSize: "26-50",
        notes: "Migrating from EasyCars CSV feed.",
        status: "new",
        createdAt: "2026-12-07T04:30:00Z",
      },
    ];
  }
  return globalForQuotes.platformQuotes;
}

function mapQuoteRow(r: Record<string, unknown>): PlatformQuoteLead {
  return {
    id: String(r.id),
    dealershipName: String(r.dealership_name),
    contactName: String(r.contact_name),
    email: String(r.email),
    phone: String(r.phone),
    state: String(r.state),
    stockSize: String(r.stock_size),
    notes: String(r.notes || ""),
    status: (r.status as QuoteLeadStatus) || "new",
    createdAt: String(r.created_at),
  };
}

export async function recordInboundQuoteSubmission(input: {
  dealershipName: string;
  contactName: string;
  email: string;
  phone: string;
  state: string;
  stockSize: string;
  notes?: string;
}): Promise<PlatformQuoteLead> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("platform_quote_leads")
        .insert({
          dealership_name: input.dealershipName,
          contact_name: input.contactName,
          email: input.email,
          phone: input.phone,
          state: input.state,
          stock_size: input.stockSize,
          notes: input.notes || "",
          status: "new",
        })
        .select("*")
        .single();
      if (!error && data) {
        return mapQuoteRow(data as Record<string, unknown>);
      }
    } catch {
      // Fallback to in-memory
    }
  }

  const lead: PlatformQuoteLead = {
    id: `quote-${Date.now()}`,
    dealershipName: input.dealershipName,
    contactName: input.contactName,
    email: input.email,
    phone: input.phone,
    state: input.state,
    stockSize: input.stockSize,
    notes: input.notes || "",
    status: "new",
    createdAt: new Date().toISOString(),
  };
  getStore().unshift(lead);
  return lead;
}

export async function listPlatformQuotesAction(): Promise<PlatformQuoteLead[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("platform_quote_leads")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (!error && data) {
        return data.map((r) => mapQuoteRow(r as Record<string, unknown>));
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return [...getStore()];
}

export async function updatePlatformQuoteStatusAction(params: {
  id: string;
  status: QuoteLeadStatus;
}): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { error } = await admin
        .from("platform_quote_leads")
        .update({ status: params.status })
        .eq("id", params.id);
      if (!error) {
        try {
          revalidatePath("/super-admin");
        } catch {
          // ignore
        }
        return { success: true };
      }
    } catch {
      // Fallback to in-memory
    }
  }

  const target = getStore().find((q) => q.id === params.id);
  if (!target) {
    return { success: false, error: "Quote request not found." };
  }
  target.status = params.status;

  try {
    revalidatePath("/super-admin");
  } catch {
    // Non-blocking in tests
  }

  return { success: true };
}
