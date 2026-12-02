import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { fetchPublishedVehiclesByHost } from "@/lib/supabase/queries";
import {
  generateAutotraderCsv,
  generateCarsalesTplsXml,
  generateDriveJsonFeed,
} from "@/lib/feeds/portal-syndication";

export async function GET(request: NextRequest) {
  const host = request.headers.get("x-tenant-host") || request.headers.get("host") || "localhost:3000";
  const protocol = host.includes("localhost") ? "http" : "https";
  const siteUrl = `${protocol}://${host}`;
  const portal = (request.nextUrl.searchParams.get("portal") || "carsales").toLowerCase();

  const { vehicles, dealershipName } = await fetchPublishedVehiclesByHost(host);
  const dealerLicence = "NSW MD #089123";

  if (portal === "autotrader" || portal === "gumtree") {
    const csv = generateAutotraderCsv({
      vehicles,
      siteUrl,
      dealerLicence,
    });
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'inline; filename="autotrader-gumtree-feed.csv"',
      },
    });
  }

  if (portal === "drive") {
    const json = generateDriveJsonFeed({
      vehicles,
      siteUrl,
      dealershipName,
      dealerLicence,
    });
    return NextResponse.json(json, { status: 200 });
  }

  const xml = generateCarsalesTplsXml({
    vehicles,
    siteUrl,
    dealershipName,
    dealerLicence,
  });

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "X-Robots-Tag": "noindex, follow",
    },
  });
}
