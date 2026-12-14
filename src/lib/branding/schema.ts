import { z } from "zod";

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const StorefrontBrandingSchema = z.object({
  dealershipId: z.string().min(1),
  primaryColor: z
    .string()
    .regex(HEX_COLOR_REGEX, "Primary color must be a valid 6-digit hex code (e.g. #2563eb)"),
  accentColor: z
    .string()
    .regex(HEX_COLOR_REGEX, "Accent color must be a valid 6-digit hex code (e.g. #0f172a)"),
  heroHeadline: z.string().trim().min(3).max(100),
  heroSubheadline: z.string().trim().min(3).max(220),
  openingHours: z.string().trim().min(3).max(120),
  aboutText: z.string().trim().max(400).optional().default(""),
  logoUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("/"),
      "Logo URL must be an HTTPS or relative path"
    )
    .optional()
    .default(""),
  // Dealership Invoice Letterhead & Australian Bank EFT Details
  legalEntityName: z.string().trim().max(140).optional().default(""),
  abn: z.string().trim().max(30).optional().default(""),
  dealerLicenceNumber: z.string().trim().max(50).optional().default(""),
  invoiceHeaderUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("/"),
      "Invoice header URL must be an HTTPS or relative path"
    )
    .optional()
    .default(""),
  invoiceFooterNote: z.string().trim().max(300).optional().default(""),
  watermarkText: z.string().trim().max(40).optional().default(""),
  bankName: z.string().trim().max(80).optional().default(""),
  bankAccountName: z.string().trim().max(100).optional().default(""),
  bankBsb: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d{3}-?\d{3}$/.test(v),
      "BSB must be 6 digits (e.g. 062-000)"
    )
    .optional()
    .default(""),
  bankAccountNumber: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d{4,14}$/.test(v),
      "Account number must be 4–14 digits"
    )
    .optional()
    .default(""),
  payId: z.string().trim().max(100).optional().default(""),
  // Per-Tenant Marketing & Retargeting Pixels
  metaPixelId: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d{5,20}$/.test(v),
      "Meta Pixel ID must be 5–20 digits (e.g. 123456789012345)"
    )
    .optional()
    .default(""),
  gaMeasurementId: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^(G|GT|AW)-[A-Z0-9]{4,20}$/i.test(v),
      "Google Analytics ID must look like G-XXXXXXXXXX"
    )
    .optional()
    .default(""),
});

export type StorefrontBranding = z.infer<typeof StorefrontBrandingSchema>;

export function getDefaultStorefrontBranding(dealershipId: string): StorefrontBranding {
  return {
    dealershipId,
    primaryColor: "#2563eb",
    accentColor: "#0f172a",
    heroHeadline: "Quality Used Cars, Transparent Drive-Away Pricing",
    heroSubheadline:
      "Every vehicle includes a verified PPSR certificate, statutory warranty clarity, and 100% drive-away pricing under Australian Consumer Law.",
    openingHours: "Mon–Sat: 8:30 AM – 5:30 PM | Sun: 10:00 AM – 4:00 PM",
    aboutText:
      "Licensed Australian motor dealer committed to transparent drive-away pricing and verified vehicle histories.",
    logoUrl: "",
    legalEntityName: "",
    abn: "",
    dealerLicenceNumber: "",
    invoiceHeaderUrl: "",
    invoiceFooterNote: "",
    watermarkText: "",
    bankName: "",
    bankAccountName: "",
    bankBsb: "",
    bankAccountNumber: "",
    payId: "",
    metaPixelId: "",
    gaMeasurementId: "",
  };
}

export function mergeBrandingWithDefaults(
  dealershipId: string,
  raw: unknown
): StorefrontBranding {
  const defaults = getDefaultStorefrontBranding(dealershipId);
  if (!raw || typeof raw !== "object") return defaults;

  const parsed = StorefrontBrandingSchema.safeParse({
    ...defaults,
    ...(raw as Record<string, unknown>),
    dealershipId,
  });

  return parsed.success ? parsed.data : defaults;
}
