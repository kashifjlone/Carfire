"use server";

import { z } from "zod";
import { cleanAbn, formatAbn, isReservedSubdomain, isValidAustralianAbn, normaliseSubdomainSlug } from "./abn";

const OnboardingInputSchema = z.object({
  dealershipName: z.string().min(2, "Dealership name must be at least 2 characters").max(100),
  abn: z
    .string()
    .transform((v) => cleanAbn(v))
    .refine((v) => isValidAustralianAbn(v), {
      message: "Please enter a valid 11-digit Australian Business Number (ATO checksum failed).",
    }),
  principalName: z.string().min(2, "Dealer Principal name is required").max(80),
  email: z.string().email("Please enter a valid business email address"),
  phone: z
    .string()
    .regex(/^(\+?61|0)[2-478](?:[ -]?[0-9]){8}$/, "Please enter a valid Australian phone number"),
  branchName: z.string().min(2, "Primary branch name is required").max(80),
  state: z.enum(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "ACT", "NT"]),
  licenceNumber: z.string().min(3, "Motor Dealer / LMCT licence number is required").max(30),
  streetAddress: z.string().min(5, "Street address is required").max(150),
  subdomain: z
    .string()
    .transform((v) => normaliseSubdomainSlug(v))
    .refine((v) => v.length >= 3 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(v), {
      message: "Subdomain must be 3–40 characters (letters, numbers, hyphens).",
    })
    .refine((v) => !isReservedSubdomain(v), {
      message: "This subdomain is reserved by the platform (ADR-12).",
    }),
  plan: z.enum(["starter", "growth", "scale"]).default("growth"),
});

export type OnboardingInput = z.infer<typeof OnboardingInputSchema>;

export interface OnboardingResult {
  success: boolean;
  error?: string;
  provisioned?: {
    dealershipId: string;
    branchId: string;
    dealershipName: string;
    formattedAbn: string;
    subdomainUrl: string;
    licenceBadge: string;
    trialEndsAt: string;
    plan: "starter" | "growth" | "scale";
  };
}

export async function completeDealershipOnboardingAction(rawInput: unknown): Promise<OnboardingResult> {
  const parsed = OnboardingInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid dealership onboarding details.",
    };
  }

  const data = parsed.data;
  const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const licencePrefix =
    data.state === "VIC" ? "VIC LMCT" : data.state === "NSW" ? "NSW MD" : `${data.state} Licence`;

  return {
    success: true,
    provisioned: {
      dealershipId: `dlr-${Date.now()}`,
      branchId: `br-${Date.now()}`,
      dealershipName: data.dealershipName,
      formattedAbn: formatAbn(data.abn),
      subdomainUrl: `https://${data.subdomain}.carfire.com.au`,
      licenceBadge: `${licencePrefix} #${data.licenceNumber.trim().toUpperCase()}`,
      trialEndsAt: trialEnds,
      plan: data.plan,
    },
  };
}
