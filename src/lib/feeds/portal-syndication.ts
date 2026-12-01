import type { Vehicle } from "@/lib/types/inventory";

export type PortalId = "carsales" | "autotrader" | "drive";

function escapeXml(unsafe: string | null | undefined): string {
  if (!unsafe) return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeCsv(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function filterPublishableVehicles(vehicles: Vehicle[]): Vehicle[] {
  return vehicles.filter(
    (v) =>
      v.publication_status === "published" &&
      (v.availability === "in_stock" || v.availability === "under_offer")
  );
}

/**
 * Generates Carsales / Nexgate (TPLS) compatible XML syndication feed.
 * Strictly enforces ACL s 48 Drive-Away price as primary price.
 */
export function generateCarsalesTplsXml(params: {
  vehicles: Vehicle[];
  siteUrl: string;
  dealershipName: string;
  dealerLicence: string;
}): string {
  const { vehicles, siteUrl, dealershipName, dealerLicence } = params;
  const baseUrl = siteUrl.replace(/\/$/, "");
  const active = filterPublishableVehicles(vehicles);

  const itemsXml = active
    .map((v) => {
      const driveAwayAud = (v.total_price_cents / 100).toFixed(2);
      const egcAud = v.egc_price_cents ? (v.egc_price_cents / 100).toFixed(2) : "";
      return `  <Vehicle>
    <StockNumber>${escapeXml(v.stock_number)}</StockNumber>
    <VIN>${escapeXml(v.vin)}</VIN>
    <Year>${v.year}</Year>
    <Make>${escapeXml(v.make)}</Make>
    <Model>${escapeXml(v.model)}</Model>
    <Badge>${escapeXml(v.variant || "")}</Badge>
    <BodyStyle>${escapeXml(v.body_type.toUpperCase())}</BodyStyle>
    <Transmission>${escapeXml(v.transmission.toUpperCase())}</Transmission>
    <FuelType>${escapeXml(v.fuel_type.toUpperCase())}</FuelType>
    <OdometerKM>${v.odometer_km}</OdometerKM>
    <DriveAwayPrice>${driveAwayAud}</DriveAwayPrice>${
      egcAud ? `\n    <EGCPrice>${egcAud}</EGCPrice>` : ""
    }
    <Currency>AUD</Currency>
    <PPSRStatus>${escapeXml(v.ppsr_status)}</PPSRStatus>
    <ListingURL>${escapeXml(`${baseUrl}/vehicles/${v.slug}`)}</ListingURL>
  </Vehicle>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<CarsalesTPLSFeed>
  <DealerName>${escapeXml(dealershipName)}</DealerName>
  <DealerLicence>${escapeXml(dealerLicence)}</DealerLicence>
  <GeneratedAt>${new Date().toISOString()}</GeneratedAt>
  <Vehicles>
${itemsXml}
  </Vehicles>
</CarsalesTPLSFeed>`;
}

/**
 * Generates Gumtree / Autotrader Dealer Central CSV feed.
 */
export function generateAutotraderCsv(params: {
  vehicles: Vehicle[];
  siteUrl: string;
  dealerLicence: string;
}): string {
  const { vehicles, siteUrl, dealerLicence } = params;
  const baseUrl = siteUrl.replace(/\/$/, "");
  const active = filterPublishableVehicles(vehicles);

  const headers = [
    "stock_number",
    "vin",
    "year",
    "make",
    "model",
    "variant",
    "body_type",
    "transmission",
    "fuel_type",
    "odometer_km",
    "drive_away_price_aud",
    "dealer_licence",
    "listing_url",
  ];

  const rows = active.map((v) =>
    [
      v.stock_number,
      v.vin,
      v.year,
      v.make,
      v.model,
      v.variant || "",
      v.body_type,
      v.transmission,
      v.fuel_type,
      v.odometer_km,
      (v.total_price_cents / 100).toFixed(2),
      dealerLicence,
      `${baseUrl}/vehicles/${v.slug}`,
    ]
      .map(escapeCsv)
      .join(",")
  );

  return [headers.join(","), ...rows].join("\n");
}

/**
 * Generates Drive.com.au JSON inventory syndication feed.
 */
export function generateDriveJsonFeed(params: {
  vehicles: Vehicle[];
  siteUrl: string;
  dealershipName: string;
  dealerLicence: string;
}) {
  const { vehicles, siteUrl, dealershipName, dealerLicence } = params;
  const baseUrl = siteUrl.replace(/\/$/, "");
  const active = filterPublishableVehicles(vehicles);

  return {
    provider: "Carfire Australia",
    dealership: dealershipName,
    dealerLicence,
    generatedAt: new Date().toISOString(),
    count: active.length,
    listings: active.map((v) => ({
      stockNumber: v.stock_number,
      vin: v.vin,
      year: v.year,
      make: v.make,
      model: v.model,
      variant: v.variant || null,
      odometerKm: v.odometer_km,
      driveAwayPriceAud: Number((v.total_price_cents / 100).toFixed(2)),
      egcPriceAud: v.egc_price_cents ? Number((v.egc_price_cents / 100).toFixed(2)) : null,
      ppsrStatus: v.ppsr_status,
      url: `${baseUrl}/vehicles/${v.slug}`,
    })),
  };
}
