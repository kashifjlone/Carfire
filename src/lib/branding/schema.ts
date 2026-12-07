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
