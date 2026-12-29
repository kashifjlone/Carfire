import { createElement } from "react";
import { ImageResponse } from "next/og";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getDefaultStorefrontBranding, mergeBrandingWithDefaults } from "@/lib/branding/schema";
import { extractWildcardSubdomain, normalizeHost } from "@/lib/domains/resolver";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DEFAULT_DEALERSHIP_ID = "11111111-1111-1111-1111-111111111111";

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.startsWith("10.") ||
    h.startsWith("192.168.") ||
    h.startsWith("169.254.")
  ) {
    return true;
  }
  const match172 = h.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function getInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return initials || "CF";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const size = url.searchParams.get("size") === "512" ? 512 : 192;
  const isMaskable = url.searchParams.get("maskable") === "1";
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
        }
      }

      if (dealershipId === DEFAULT_DEALERSHIP_ID && tenantSlugParam) {
        const { data: slugDealer } = await admin
          .from("dealerships")
          .select("id")
          .eq("slug", tenantSlugParam.trim().toLowerCase())
          .maybeSingle();
        if (slugDealer?.id) {
          dealershipId = slugDealer.id;
        }
      }

      const { data: dealer } = await admin
        .from("dealerships")
        .select("id, name, feature_flags")
        .eq("id", dealershipId)
        .maybeSingle();

      if (dealer) {
        dealershipName = (dealer.name as string) || dealershipName;
        const flags = (dealer.feature_flags as Record<string, unknown> | null) || null;
        branding = mergeBrandingWithDefaults(dealershipId, flags?.branding);
      }
    } catch {
      // Fall back to default branding safely
    }
  }

  const primaryColor = /^#[0-9a-f]{6}$/i.test(branding.primaryColor)
    ? branding.primaryColor
    : "#2563eb";
  const initials = getInitials(dealershipName);

  // Attempt safe remote logo fetch only for public HTTPS URLs (SSRF-filtered)
  let embeddedLogoDataUrl: string | null = null;
  if (branding.logoUrl && branding.logoUrl.startsWith("https://")) {
    try {
      const logoUrl = new URL(branding.logoUrl);
      if (!isPrivateHostname(logoUrl.hostname)) {
        const res = await fetch(logoUrl.toString(), {
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        });
        if (res.ok) {
          const contentType = res.headers.get("content-type") || "";
          if (
            contentType.startsWith("image/png") ||
            contentType.startsWith("image/jpeg") ||
            contentType.startsWith("image/webp")
          ) {
            const buf = await res.arrayBuffer();
            if (buf.byteLength > 0 && buf.byteLength <= 2 * 1024 * 1024) {
              embeddedLogoDataUrl = `data:${contentType.split(";")[0]};base64,${Buffer.from(buf).toString("base64")}`;
            }
          }
        }
      }
    } catch {
      embeddedLogoDataUrl = null;
    }
  }

  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: embeddedLogoDataUrl ? "#ffffff" : primaryColor,
          color: "#ffffff",
          fontSize: Math.round(size * (isMaskable ? 0.3 : 0.36)),
          fontWeight: 900,
          letterSpacing: "-0.03em",
          borderRadius: isMaskable ? 0 : Math.round(size * 0.18),
        },
      },
      embeddedLogoDataUrl
        ? createElement("img", {
            src: embeddedLogoDataUrl,
            width: Math.round(size * (isMaskable ? 0.64 : 0.78)),
            height: Math.round(size * (isMaskable ? 0.64 : 0.78)),
            style: { objectFit: "contain" },
          })
        : initials
    ),
    {
      width: size,
      height: size,
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
