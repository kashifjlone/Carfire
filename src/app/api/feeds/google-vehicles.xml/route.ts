import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { generateGoogleVehiclesXml } from "@/lib/feeds/google-vehicles";
import { fetchPublishedVehiclesByHost } from "@/lib/supabase/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const host =
    request.headers.get("x-tenant-host") || request.headers.get("host") || "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  const siteUrl = `${protocol}://${host}`;

  const { vehicles, dealershipName } = await fetchPublishedVehiclesByHost(host);

  const xmlContent = generateGoogleVehiclesXml({
    vehicles,
    siteUrl,
    dealershipName,
  });

  return new NextResponse(xmlContent, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex, follow",
    },
  });
}
