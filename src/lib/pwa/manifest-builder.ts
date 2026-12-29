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

export function buildTenantManifest(input: TenantManifestInput): WebAppManifest {
  const cleanName = input.dealershipName.trim() || "Carfire Dealership";
  const shortName = Array.from(cleanName).slice(0, 24).join("").trim() || "Carfire";
  const slug = input.slug?.trim();

  // On custom/subdomain hosts, start at /storefront (or /). On shared root host, keep tenant param if known.
  const startUrl =
    input.isCustomOrSubdomainHost || !slug
      ? "/storefront"
      : `/storefront?tenant=${encodeURIComponent(slug)}`;

  const tenantQuery = slug ? `tenant=${encodeURIComponent(slug)}&` : "";
  const icon192 = `/app-icon?${tenantQuery}size=192`;
  const icon192Maskable = `/app-icon?${tenantQuery}size=192&maskable=1`;
  const icon512 = `/app-icon?${tenantQuery}size=512`;
  const icon512Maskable = `/app-icon?${tenantQuery}size=512&maskable=1`;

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
        src: icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: icon192Maskable,
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: icon512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: icon512Maskable,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
