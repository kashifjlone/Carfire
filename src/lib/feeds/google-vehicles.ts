import type { Vehicle } from "@/lib/types/inventory";

function escapeXml(unsafe: string | null | undefined): string {
  if (!unsafe) return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates Google Merchant Center Vehicle Listings RSS 2.0 XML Feed.
 * Supports free organic vehicle listings on Google Search & Google Business Profile.
 * Strictly outputs published stock with ACL s 48 Drive-Away pricing and zero private costs.
 */
export function generateGoogleVehiclesXml(params: {
  vehicles: Vehicle[];
  siteUrl: string;
  dealershipName: string;
}): string {
  const { vehicles, siteUrl, dealershipName } = params;
  const baseUrl = siteUrl.replace(/\/$/, "");

  const feedVehicles = vehicles.filter(
    (v) =>
      v.publication_status === "published" &&
      (v.availability === "in_stock" || v.availability === "under_offer")
  );

  const itemsXml = feedVehicles
    .map((v) => {
      const priceAud = (v.total_price_cents / 100).toFixed(2);
      const vehicleUrl = `${baseUrl}/vehicles/${v.slug}`;
      const title = `${v.year} ${v.make} ${v.model} ${v.variant || ""}`.trim();
      const coverImage = v.cover_image_key
        ? `${process.env.R2_PUBLIC_DOMAIN || "https://media.platform.com.au"}/${v.cover_image_key}`
        : `${baseUrl}/images/placeholder-car.webp`;
      const description =
        v.public_description ||
        `${title} — ${v.odometer_km.toLocaleString("en-AU")} km, ${v.transmission}, ${v.fuel_type}. Drive-away price at ${dealershipName}.`;

      return `    <item>
      <g:id>${escapeXml(v.stock_number || v.id)}</g:id>
      <g:title>${escapeXml(title)}</g:title>
      <g:description>${escapeXml(description)}</g:description>
      <g:link>${escapeXml(vehicleUrl)}</g:link>
      <g:image_link>${escapeXml(coverImage)}</g:image_link>
      <g:condition>${v.condition === "new" ? "new" : "used"}</g:condition>
      <g:availability>${v.availability === "in_stock" ? "in_stock" : "limited_availability"}</g:availability>
      <g:price>${priceAud} AUD</g:price>
      <g:brand>${escapeXml(v.make)}</g:brand>
      <g:vehicle_model>${escapeXml(v.model)}</g:vehicle_model>
      <g:year>${v.year}</g:year>
      <g:mileage>${v.odometer_km} km</g:mileage>
      <g:vin>${escapeXml(v.vin)}</g:vin>
      <g:transmission>${escapeXml(v.transmission)}</g:transmission>
      <g:fuel_type>${escapeXml(v.fuel_type)}</g:fuel_type>
      <g:google_product_category>916</g:google_product_category>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(dealershipName)} - Google Free Vehicle Listings</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>Live drive-away vehicle inventory feed for Google Merchant Center</description>
${itemsXml}
  </channel>
</rss>`;
}
