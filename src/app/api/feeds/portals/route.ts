import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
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

  const dealerName = "Peninsula Motor Group";
  const dealerLicence = "NSW MD #089123";

  if (portal === "autotrader" || portal === "gumtree") {
    const csv = generateAutotraderCsv({
      vehicles: SAMPLE_VEHICLES,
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
      vehicles: SAMPLE_VEHICLES,
      siteUrl,
      dealershipName: dealerName,
      dealerLicence,
    });
    return NextResponse.json(json, { status: 200 });
  }

  const xml = generateCarsalesTplsXml({
    vehicles: SAMPLE_VEHICLES,
    siteUrl,
    dealershipName: dealerName,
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
