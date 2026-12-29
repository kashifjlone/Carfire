import { describe, expect, it } from "vitest";
import { buildTenantManifest } from "@/lib/pwa/manifest-builder";
import { getDefaultStorefrontBranding } from "@/lib/branding/schema";

describe("Dynamic Per-Tenant PWA Manifest Builder", () => {
  const dealerId = "11111111-1111-1111-1111-111111111111";

  it("builds tenant-specific manifest with custom domain start_url and dealer logo", () => {
    const branding = {
      ...getDefaultStorefrontBranding(dealerId),
      primaryColor: "#dc2626",
      logoUrl: "https://cdn.example.com/dealerships/1/logo.png",
      aboutText: "Melbourne's trusted used hybrid specialists.",
    };

    const manifest = buildTenantManifest({
      dealershipName: "Yarra Valley Hybrid Motors",
      slug: "yarra-hybrid",
      branding,
      isCustomOrSubdomainHost: true,
    });

    expect(manifest.name).toBe("Yarra Valley Hybrid Motors");
    expect(manifest.theme_color).toBe("#dc2626");
    expect(manifest.start_url).toBe("/storefront");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons[0].src).toBe("/app-icon?tenant=yarra-hybrid&size=192");
    expect(manifest.icons[0].type).toBe("image/png");
    expect(manifest.icons[1].src).toBe("/app-icon?tenant=yarra-hybrid&size=192&maskable=1");
    expect(manifest.icons[1].purpose).toBe("maskable");
    expect(manifest.icons[2].src).toBe("/app-icon?tenant=yarra-hybrid&size=512");
    expect(manifest.icons[2].sizes).toBe("512x512");
    expect(manifest.icons[3].src).toBe("/app-icon?tenant=yarra-hybrid&size=512&maskable=1");
    expect(manifest.icons[3].purpose).toBe("maskable");
  });

  it("falls back to tenant query param and PNG /app-icon on shared root host", () => {
    const manifest = buildTenantManifest({
      dealershipName: "Peninsula Motors",
      slug: "peninsula-motors",
      branding: getDefaultStorefrontBranding(dealerId),
      isCustomOrSubdomainHost: false,
    });

    expect(manifest.start_url).toBe("/storefront?tenant=peninsula-motors");
    expect(manifest.icons[0].src).toBe("/app-icon?tenant=peninsula-motors&size=192");
    expect(manifest.icons[0].type).toBe("image/png");
    expect(manifest.icons[0].sizes).toBe("192x192");
  });
});
