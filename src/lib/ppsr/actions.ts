"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { isValidAustralianVin, performPpsrAndNevdisSearch } from "./verifier";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { PpsrCertificate } from "@/lib/types/ppsr";

const RunPpsrCheckSchema = z.object({
  vehicleId: z.string().uuid().or(z.string().min(1)),
  vin: z.string().min(17).max(17),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1900),
  dealerName: z.string().optional(),
  forceEncumbrance: z.boolean().optional(),
});

export interface PpsrActionResult {
  success: boolean;
  message?: string;
  error?: string;
  certificate?: PpsrCertificate;
}

// In-memory cache for recent PPSR search certificates
const globalForPpsr = globalThis as unknown as {
  ppsrCertificatesCache?: Map<string, PpsrCertificate>;
};

if (!globalForPpsr.ppsrCertificatesCache) {
  globalForPpsr.ppsrCertificatesCache = new Map<string, PpsrCertificate>();
}

export async function runVehiclePpsrCheckAction(rawInput: unknown): Promise<PpsrActionResult> {
  const parsed = RunPpsrCheckSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid PPSR lookup parameters",
    };
  }

  const data = parsed.data;

  if (!isValidAustralianVin(data.vin)) {
    return {
      success: false,
      error: `Invalid Australian 17-character VIN (${data.vin}). Characters I, O, and Q are disallowed under ISO 3779.`,
    };
  }

  try {
    const certificate = performPpsrAndNevdisSearch({
      vin: data.vin,
      make: data.make,
      model: data.model,
      year: data.year,
      dealerName: data.dealerName,
      forceEncumbrance: data.forceEncumbrance,
    });

    // Cache certificate by VIN
    globalForPpsr.ppsrCertificatesCache?.set(data.vin.toUpperCase(), certificate);

    // Persist PPSR status & timestamp to public.vehicles when DB is connected
    const admin = createServiceRoleClient();
    if (admin && process.env.NODE_ENV !== "test") {
      const dbPpsrStatus = certificate.hasFinancialEncumbrance ? "interest_registered" : "clear";
      await admin
        .from("vehicles")
        .update({
          ppsr_status: dbPpsrStatus,
          ppsr_checked_at: new Date().toISOString().slice(0, 10),
        })
        .eq("vin", data.vin.toUpperCase());
    }

    try {
      revalidatePath("/admin/inventory");
      revalidatePath("/admin/compliance");
      revalidatePath("/vehicles/[slug]");
    } catch {}

    return {
      success: true,
      message: `PPSR & NEVDIS Title Search Certificate generated: ${certificate.certificateNumber}`,
      certificate,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to execute PPSR search";
    return {
      success: false,
      error: message,
    };
  }
}

export async function getPpsrCertificateForVin(vin: string): Promise<PpsrCertificate | null> {
  if (!vin) return null;
  return globalForPpsr.ppsrCertificatesCache?.get(vin.toUpperCase()) || null;
}
