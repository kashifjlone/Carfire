import type { SupabaseClient } from "@supabase/supabase-js";
import {
  normalizeContactEmail,
  normalizeContactPhone,
} from "@/lib/crm/contacts";

export interface UpsertCustomerContactInput {
  dealershipId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
}

/**
 * Automatically saves or updates a deduplicated customer contact in `public.customers`
 * scoped strictly to `dealership_id`.
 *
 * Matching priority:
 *  1. Real email (case-insensitive within the same dealership)
 *  2. Normalized Australian/international phone number within the same dealership
 *
 * When a matching contact already exists, missing phone/email/name fields are enriched
 * and `updated_at` is refreshed so the CRM Contacts list stays current without duplicates.
 */
export async function upsertTenantCustomerContact(
  supabase: SupabaseClient,
  input: UpsertCustomerContactInput
): Promise<{ customerId: string | null; error?: string }> {
  const cleanName = input.name.trim() || "Website Buyer";
  const cleanEmail = normalizeContactEmail(input.email);
  const rawPhone = (input.phone || "").trim();
  const normalizedPhone = normalizeContactPhone(rawPhone);

  type CustomerRow = {
    id: string;
    name?: string | null;
    email?: string | null;
    phone?: string | null;
  };

  let existing: CustomerRow | null = null;

  // 1. Match by real email first (scoped to dealership)
  if (cleanEmail) {
    const { data } = await supabase
      .from("customers")
      .select("id, name, email, phone")
      .eq("dealership_id", input.dealershipId)
      .ilike("email", cleanEmail)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data?.id) {
      existing = data as CustomerRow;
    }
  }

  // 2. Fallback: match by phone (exact or AU-normalized digits) within the same dealership
  if (!existing && normalizedPhone) {
    const { data: exactPhoneMatch } = await supabase
      .from("customers")
      .select("id, name, email, phone")
      .eq("dealership_id", input.dealershipId)
      .eq("phone", rawPhone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (exactPhoneMatch?.id) {
      existing = exactPhoneMatch as CustomerRow;
    } else {
      const last6 = normalizedPhone.slice(-6);
      const { data: candidates } = await supabase
        .from("customers")
        .select("id, name, email, phone")
        .eq("dealership_id", input.dealershipId)
        .ilike("phone", `%${last6}%`)
        .limit(25);

      const matched = (candidates || []).find(
        (row) => normalizeContactPhone(row.phone) === normalizedPhone
      );
      if (matched?.id) {
        existing = matched as CustomerRow;
      }
    }
  }

  const nowIso = new Date().toISOString();

  if (existing) {
    const updates: Record<string, unknown> = { updated_at: nowIso };
    const existingEmail = normalizeContactEmail(existing.email);
    const existingPhone = (existing.phone || "").trim();
    const existingName = (existing.name || "").trim();

    if (!existingEmail && cleanEmail) {
      updates.email = cleanEmail;
    }
    if (!existingPhone && rawPhone) {
      updates.phone = rawPhone;
    }
    if (
      (!existingName || existingName === "Website Buyer" || existingName === "Customer") &&
      cleanName &&
      cleanName !== "Website Buyer"
    ) {
      updates.name = cleanName;
    }

    await supabase
      .from("customers")
      .update(updates)
      .eq("id", existing.id)
      .eq("dealership_id", input.dealershipId);

    return { customerId: String(existing.id) };
  }

  const { data: created, error } = await supabase
    .from("customers")
    .insert({
      dealership_id: input.dealershipId,
      name: cleanName,
      email: cleanEmail || null,
      phone: rawPhone || null,
    })
    .select("id")
    .single();

  if (error || !created?.id) {
    return {
      customerId: null,
      error: error?.message || "Failed to save customer contact.",
    };
  }

  return { customerId: String(created.id) };
}
