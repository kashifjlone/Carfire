"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { cleanAbn, formatAbn, isReservedSubdomain, isValidAustralianAbn, normaliseSubdomainSlug } from "./abn";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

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
  ownerPassword: z
    .string()
    .trim()
    .refine((val) => val.length === 0 || val.length >= 8, {
      message: "Owner password must be at least 8 characters.",
    })
    .optional()
    .default(""),
  turnstileToken: z.string().optional().default(""),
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
    persistedToDb?: boolean;
    ownerAccountCreated?: boolean;
    ownerEmail?: string;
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
  if (process.env.NODE_ENV !== "test") {
    const headerStore = await headers();
    const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const turnstileResult = await verifyTurnstileToken({
      token: data.turnstileToken,
      remoteIp: clientIp,
    });
    if (!turnstileResult.success) {
      return {
        success: false,
        error: "Security verification failed. Please complete the Turnstile check and try again.",
      };
    }
  }

  const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const licencePrefix =
    data.state === "VIC" ? "VIC LMCT" : data.state === "NSW" ? "NSW MD" : `${data.state} Licence`;
  const cleanLicenceNo = data.licenceNumber.trim().toUpperCase();
  const licenceBadge = `${licencePrefix} #${cleanLicenceNo}`;
  const subdomainHostname = `${data.subdomain}.carfire.com.au`;

  let dealershipId = `dlr-${Date.now()}`;
  let branchId = `br-${Date.now()}`;
  let persistedToDb = false;
  let ownerAccountCreated = false;
  const normalizedOwnerEmail = data.email.toLowerCase().trim();

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const uniqueSlug = `${data.subdomain}-${Date.now().toString().slice(-4)}`;
      const { data: existing } = await admin
        .from("dealerships")
        .select("id")
        .eq("slug", data.subdomain)
        .maybeSingle();

      const slugToUse = existing ? uniqueSlug : data.subdomain;
      const hostToUse = `${slugToUse}.carfire.com.au`;

      const { data: dealerRow, error: dealerErr } = await admin
        .from("dealerships")
        .insert({
          name: data.dealershipName,
          legal_entity_name: `${data.dealershipName} Pty Ltd`,
          abn: data.abn,
          slug: slugToUse,
          subscription_status: "trialing",
          primary_domain: hostToUse,
          phone: data.phone,
          email: data.email,
        })
        .select("id")
        .single();

      if (!dealerErr && dealerRow?.id) {
        dealershipId = dealerRow.id;

        const { data: branchRow } = await admin
          .from("branches")
          .insert({
            dealership_id: dealershipId,
            name: data.branchName,
            address: data.streetAddress,
            state: data.state,
            phone: data.phone,
          })
          .select("id")
          .single();

        if (branchRow?.id) {
          branchId = branchRow.id;
        }

        await Promise.all([
          admin.from("dealer_licenses").insert({
            dealership_id: dealershipId,
            branch_id: branchRow?.id || null,
            licence_type: data.state === "VIC" ? "LMCT" : "Motor Dealer Licence",
            licence_number: cleanLicenceNo,
            jurisdiction: data.state,
            status: "active",
          }),
          admin.from("dealership_domains").insert({
            dealership_id: dealershipId,
            hostname: hostToUse,
            status: "active",
            is_primary: true,
            ssl_status: "provisioned",
          }),
        ]);

        // Auto-provision Dealership Owner Supabase Auth user + active owner membership
        if (data.ownerPassword && data.ownerPassword.length >= 8) {
          let ownerUserId: string | null = null;
          const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
            email: normalizedOwnerEmail,
            password: data.ownerPassword,
            email_confirm: true,
            user_metadata: { full_name: data.principalName, phone: data.phone },
          });

          if (createdUser?.user?.id) {
            ownerUserId = createdUser.user.id;
          } else if (userErr) {
            const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
            const existingUser = listRes?.users?.find(
              (u) => u.email?.toLowerCase() === normalizedOwnerEmail
            );
            if (existingUser?.id) {
              ownerUserId = existingUser.id;
            }
          }

          if (ownerUserId) {
            const { error: memErr } = await admin.from("memberships").insert({
              user_id: ownerUserId,
              dealership_id: dealershipId,
              role: "owner",
              status: "active",
              all_branches: true,
            });
            if (!memErr) {
              ownerAccountCreated = true;
            }
          }
        }

        persistedToDb = true;
      }
    } catch {
      // Non-fatal fallback if DB is unreachable
    }
  }

  return {
    success: true,
    provisioned: {
      dealershipId,
      branchId,
      dealershipName: data.dealershipName,
      formattedAbn: formatAbn(data.abn),
      subdomainUrl: `https://${subdomainHostname}`,
      licenceBadge,
      trialEndsAt: trialEnds,
      plan: data.plan,
      persistedToDb,
      ownerAccountCreated,
      ownerEmail: normalizedOwnerEmail,
    },
  };
}
