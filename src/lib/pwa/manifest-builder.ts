import type { StorefrontBranding } from "@/lib/branding/schema";

export interface TenantManifestInput {
  dealershipName: string;
  slug?: string | null;
  branding: StorefrontBranding;
  isCustomOrSubdomainHost?: boolean;
}

export interface WebAppManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: "standalone";
  orientation: "portrait";
  background_color: string;
  theme_color: string;
  categories: string[];
  icons: Array<{
    src: string;
    sizes: string;
    type: string;
    purpose: "any" | "maskable";
  }>;
}

function inferIconMimeType(iconUrl: string): string {
  const clean = iconUrl.split("?")[0].toLowerCase();
  if (clean.endsWith(".svg")) return "image/svg+xml";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

export function buildTenantManifest(input: TenantManifestInput): WebAppManifest {
  const cleanName = input.dealershipName.trim() || "Carfire Dealership";
  const shortName = Array.from(cleanName).slice(0, 24).join("").trim() || "Carfire";
  const slug = input.slug?.trim();

  // On custom/subdomain hosts, start at /storefront (or /). On shared root host, keep tenant param if known.
  const startUrl =
    input.isCustomOrSubdomainHost || !slug
      ? "/storefront"
      : `/storefront?tenant=${encodeURIComponent(slug)}`;

  const customLogo = input.branding.logoUrl?.trim();
  const iconSrc = customLogo && (customLogo.startsWith("https://") || customLogo.startsWith("/"))
    ? customLogo
    : "/icons/carfire-icon.svg";
  const iconType = inferIconMimeType(iconSrc);
  const iconSizes = iconType === "image/svg+xml" ? "any" : "512x512";

  return {
    id: startUrl,
    name: cleanName,
    short_name: shortName,
    description:
      input.branding.aboutText?.trim() ||
      `${cleanName} — Verified used vehicles with transparent drive-away pricing.`,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: input.branding.primaryColor || "#2563eb",
    categories: ["auto", "shopping", "business"],
    icons: [
      {
        src: iconSrc,
        sizes: iconSizes,
        type: iconType,
        purpose: "any",
      },
      {
        src: iconSrc,
        sizes: iconSizes,
        type: iconType,
        purpose: "maskable",
      },
    ],
  };
}
