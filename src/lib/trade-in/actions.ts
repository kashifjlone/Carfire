"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { addGlobalLead } from "@/lib/crm/leads-store";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { estimateTradeInValuation } from "./valuation";
import { generateTradeInPhotoPresign, TRADE_IN_PHOTO_SLOTS, type TradeInPresignResult } from "./photo-upload";

const TradeInPhotoRefSchema = z.object({
  slot: z.enum(TRADE_IN_PHOTO_SLOTS),
  key: z.string().startsWith("private/dealerships/", "Trade-in photos must use private R2 prefix"),
  previewUrl: z.string().optional(),
});

const TradeInInputSchema = z.object({
  dealershipId: z.string().default("11111111-1111-1111-1111-111111111111"),
  vehicleTitle: z.string().min(1),
  stockNumber: z.string().optional(),
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  phone: z.string().regex(/^(\+?61|0)[2-478](?:[ -]?[0-9]){8}$/, "Please enter a valid Australian phone number"),
  rego: z.string().min(1, "Registration number is required").max(10),
  regoState: z.enum(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"]),
  make: z.string().min(1, "Vehicle make is required"),
  model: z.string().min(1, "Vehicle model is required"),
  year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
  odometerKm: z.number().int().positive("Odometer reading must be greater than 0"),
  condition: z.enum(["excellent", "good", "fair", "poor"]),
  comments: z.string().max(500).optional(),
  photos: z.array(TradeInPhotoRefSchema).max(4).optional(),
  turnstileToken: z.string().optional(),
  honeypot: z.string().max(0, "Spam detected"), // Anti-spam honeypot
});

export async function createTradeInPhotoPresignAction(rawInput: unknown): Promise<TradeInPresignResult> {
  return generateTradeInPhotoPresign(rawInput);
}

export type TradeInInput = z.infer<typeof TradeInInputSchema>;

export interface TradeInValuationResult {
  success: boolean;
  message?: string;
  error?: string;
  valuation?: {
    minAud: number;
    maxAud: number;
    indicativeTradeAud: number;
  };
}

export async function submitTradeInAction(rawInput: unknown): Promise<TradeInValuationResult> {
  const parsed = TradeInInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid trade-in submission",
    };
  }

  const data = parsed.data;

  // Verify Turnstile token when provided by client widget
  if (data.turnstileToken) {
    const turnstileRes = await verifyTurnstileToken({ token: data.turnstileToken });
    if (!turnstileRes.success) {
      return {
        success: false,
        error: turnstileRes.error || "Anti-spam verification failed. Please try again.",
      };
    }
  }

  // Calculate valuation
  const valuation = estimateTradeInValuation({
    year: data.year,
    odometerKm: data.odometerKm,
    condition: data.condition,
  });

  const photoCount = data.photos?.length || 0;
  const photoSuffix = photoCount > 0 ? ` [${photoCount} private trade-in photo(s) attached]` : "";
  const tradeInSummary = `Trade-in enquiry for ${data.vehicleTitle}. Odometer: ${data.odometerKm.toLocaleString()} km, Condition: ${data.condition.toUpperCase()}. Estimated range: $${valuation.minAud.toLocaleString()} - $${valuation.maxAud.toLocaleString()} AUD.${photoSuffix}`;

  // Persist to Supabase CRM & trade_in_requests when service-role client is available
  const admin = createServiceRoleClient();
  let persistedToDb = false;

  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const normalizedEmail = data.email.toLowerCase().trim();
      const { data: existingCustomer } = await admin
        .from("customers")
        .select("id")
        .eq("dealership_id", data.dealershipId)
        .eq("email", normalizedEmail)
        .maybeSingle();

      let customerId = existingCustomer?.id || null;
      if (!customerId) {
        const { data: newCustomer } = await admin
          .from("customers")
          .insert({
            dealership_id: data.dealershipId,
            name: data.name,
            email: normalizedEmail,
            phone: data.phone,
          })
          .select("id")
          .single();
        customerId = newCustomer?.id || null;
      }

      if (customerId) {
        await admin.from("inquiries").insert({
          dealership_id: data.dealershipId,
          source: "trade_in_form",
          payload: {
            name: data.name,
            email: normalizedEmail,
            phone: data.phone,
            rego: data.rego.toUpperCase(),
            regoState: data.regoState,
            make: data.make,
            model: data.model,
            year: data.year,
            odometerKm: data.odometerKm,
            condition: data.condition,
            vehicleTitle: data.vehicleTitle,
            photos: data.photos || [],
            valuation,
          },
        });

        await admin.from("trade_in_requests").insert({
          dealership_id: data.dealershipId,
          customer_id: customerId,
          rego: data.rego.toUpperCase(),
          rego_state: data.regoState,
          make: data.make,
          model: data.model,
          year: data.year,
          odometer_km: data.odometerKm,
          condition: data.condition,
          status: "pending",
        });

        const { data: leadRow } = await admin
          .from("leads")
          .insert({
            dealership_id: data.dealershipId,
            customer_id: customerId,
            stage: "new",
          })
          .select("id")
          .single();

        if (leadRow?.id) {
          await admin.from("lead_activities").insert({
            dealership_id: data.dealershipId,
            lead_id: leadRow.id,
            activity_type: "note",
            details: {
              note: tradeInSummary,
              photos: data.photos || [],
            },
          });
        }
        persistedToDb = true;
      }
    } catch (err) {
      console.error("Failed to persist trade-in to Supabase:", err);
    }
  }

  if (!persistedToDb) {
    // Fallback in-memory lead stream for local/test environments
    addGlobalLead({
      id: `lead-trd-${Date.now()}`,
      name: data.name,
      email: data.email,
      phone: data.phone,
      vehicleTitle: `Trade-In: ${data.year} ${data.make} ${data.model} (Rego: ${data.rego} ${data.regoState})`,
      source: "Trade-In Request",
      stage: "new",
      createdAt: "Just now",
      message: tradeInSummary,
      tradeInPhotos: data.photos,
    });
  }

  try {
    revalidatePath("/admin/leads");
  } catch {
    // In unit test environments, static generation store may not be present
  }

  return {
    success: true,
    valuation,
    message: "Trade-in appraisal submitted successfully! A dealership consultant will confirm the valuation.",
  };
}
