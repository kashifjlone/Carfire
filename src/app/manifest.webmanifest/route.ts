import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getDefaultStorefrontBranding, mergeBrandingWithDefaults } from "@/lib/branding/schema";
import { buildTenantManifest } from "@/lib/pwa/manifest-builder";
import { extractWildcardSubdomain, normalizeHost } from "@/lib/domains/resolver";

export const dynamic = "force-dynamic";

const DEFAULT_DEALERSHIP_ID = "11111111-1111-1111-1111-111111111111";

const MANIFEST_HEADERS = {
  "Content-Type": "application/manifest+json; charset=utf-8",
  // Cacheable per host so Android Chrome's WebAPK minting service can reliably
  // fetch the manifest and install a real standalone app (not a bare shortcut).
  "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
  Vary: "Host, X-Forwarded-Host",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const cleanHost = normalizeHost(rawHost);
  const wildcardSlug = extractWildcardSubdomain(rawHost);

  const tenantSlugParam =
    url.searchParams.get("tenant") ||
    url.searchParams.get("dealership") ||
    wildcardSlug ||
    "";

  let dealershipId = DEFAULT_DEALERSHIP_ID;
  let dealershipName = "Carfire Dealership";
  let slug: string | null = null;
  let isCustomOrSubdomainHost = false;
  let branding = getDefaultStorefrontBranding(DEFAULT_DEALERSHIP_ID);

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      if (cleanHost && !cleanHost.includes("localhost") && !cleanHost.startsWith("127.0.0.1")) {
        const { data: domainRow } = await admin
          .from("dealership_domains")
          .select("dealership_id")
          .eq("hostname", cleanHost)
          .eq("status", "active")
          .maybeSingle();

        if (domainRow?.dealership_id) {
          dealershipId = domainRow.dealership_id;
          isCustomOrSubdomainHost = true;
        }
      }

      if (!isCustomOrSubdomainHost && tenantSlugParam) {
        const { data: slugDealer } = await admin
          .from("dealerships")
          .select("id")
          .eq("slug", tenantSlugParam.trim().toLowerCase())
          .maybeSingle();

        if (slugDealer?.id) {
          dealershipId = slugDealer.id;
          if (wildcardSlug) {
            isCustomOrSubdomainHost = true;
          }
        }
      }

      const { data: dealer } = await admin
        .from("dealerships")
        .select("id, name, slug, feature_flags")
        .eq("id", dealershipId)
        .maybeSingle();

      if (dealer) {
        dealershipName = (dealer.name as string) || dealershipName;
        slug = (dealer.slug as string | null) ?? null;
        const flags = (dealer.feature_flags as Record<string, unknown> | null) || null;
        branding = mergeBrandingWithDefaults(dealershipId, flags?.branding);
      }
    } catch {
      // Fall back to default manifest safely
    }
  }

  const manifest = buildTenantManifest({
    dealershipName,
    slug,
    branding,
    isCustomOrSubdomainHost,
  });

  return NextResponse.json(manifest, { headers: MANIFEST_HEADERS });
}
