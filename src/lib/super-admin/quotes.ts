"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";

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

export async function recordInboundQuoteSubmission(input: {
  dealershipName: string;
  contactName: string;
  email: string;
  phone: string;
  state: string;
  stockSize: string;
  notes?: string;
}): Promise<PlatformQuoteLead> {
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
