import { formatAud, formatKm } from "@/lib/utils";
import type { Vehicle } from "@/lib/types/inventory";

export type SocialPlatform = "facebook" | "instagram";
export type SocialPostType = "new_arrival" | "price_drop" | "just_sold" | "custom";

export const DEFAULT_SOCIAL_HASHTAGS = "#UsedCarsAustralia #DriveAway #CarSales";
export const MAX_SOCIAL_CAROUSEL_IMAGES = 10;

const DEFAULT_R2_PUBLIC_BASE = (
  process.env.R2_PUBLIC_DOMAIN ||
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
).replace(/\/+$/, "");

/**
 * Resolves a stored Cloudflare R2 key or external URL into a public HTTPS image URL
 * suitable for Meta Graph API ingestion (Facebook & Instagram).
 */
export function resolvePublicMediaUrl(
  keyOrUrl: string,
  r2Base: string = DEFAULT_R2_PUBLIC_BASE
): string {
  const trimmed = keyOrUrl.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${r2Base.replace(/\/+$/, "")}/${trimmed.replace(/^\/+/, "")}`;
}

/**
 * Builds the canonical public Vehicle Detail Page URL for a dealership,
 * prioritizing the dealer's verified custom domain when present.
 */
export function buildDealershipVehicleUrl(params: {
  slug: string;
  primaryDomain?: string | null;
  dealershipSlug?: string | null;
  fallbackOrigin?: string;
}): string {
  const cleanSlug = params.slug.replace(/^\/+/, "");
  const primary = params.primaryDomain?.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (primary) {
    return `https://${primary}/vehicles/${cleanSlug}`;
  }

  const rootBase = (
    params.fallbackOrigin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://carfire.co.uk"
  ).replace(/\/+$/, "");

  return `${rootBase}/vehicles/${cleanSlug}`;
}

/**
 * Generates an ACL s 48 compliant social post caption where `total_price_cents`
 * (Drive-Away price) is always the sole headline price.
 */
export function buildVehicleSocialCaption(params: {
  vehicle: Pick<
    Vehicle,
    | "year"
    | "make"
    | "model"
    | "variant"
    | "total_price_cents"
    | "odometer_km"
    | "transmission"
    | "fuel_type"
    | "body_type"
    | "stock_number"
    | "condition"
    | "ppsr_status"
    | "features"
    | "public_description"
  >;
  dealershipName: string;
  vehicleUrl: string;
  postType: SocialPostType;
  hashtags?: string;
  dealerPhone?: string;
}): string {
  const { vehicle, dealershipName, vehicleUrl, postType, dealerPhone } = params;
  const title = [vehicle.year, vehicle.make, vehicle.model, vehicle.variant]
    .filter(Boolean)
    .join(" ")
    .trim();

  const driveAway = formatAud(vehicle.total_price_cents);
  const kmText = formatKm(vehicle.odometer_km);
  const transLabel = capitalizeWord(vehicle.transmission);
  const fuelLabel = capitalizeWord(vehicle.fuel_type);
  const bodyLabel = capitalizeWord(vehicle.body_type);

  const hashtagLine = buildSmartHashtags(vehicle.make, vehicle.model, params.hashtags);

  if (postType === "just_sold") {
    const lines = [
      `✅ JUST SOLD! — ${title}`,
      "",
      `Congratulations to the happy new owner from ${dealershipName}!`,
      `Looking for a similar ${vehicle.make} ${vehicle.model}? Browse our latest Drive-Away stock online:`,
      `🔗 ${vehicleUrl}`,
    ];
    if (dealerPhone) lines.push(`📞 Call our team: ${dealerPhone}`);
    lines.push("", hashtagLine);
    return lines.join("\n").trim();
  }

  const headline =
    postType === "price_drop"
      ? `🔥 PRICE REDUCED — ${title}`
      : `🚗 JUST ARRIVED — ${title}`;

  const bullets: string[] = [
    `💰 ${driveAway} Drive Away (All Govt Charges Included)`,
    `📍 ${kmText} • ${transLabel} • ${fuelLabel} • ${bodyLabel}`,
    `🏷️ Stock #${vehicle.stock_number}`,
  ];

  if (vehicle.ppsr_status === "clear") {
    bullets.push("🛡️ Clear PPSR Title Verified");
  }

  const topFeatures = (vehicle.features || []).filter(Boolean).slice(0, 4);
  if (topFeatures.length > 0) {
    bullets.push(`✨ Highlights: ${topFeatures.join(" • ")}`);
  }

  const lines = [headline, "", ...bullets, ""];

  if (vehicle.public_description?.trim()) {
    const excerpt =
      vehicle.public_description.trim().length > 220
        ? `${vehicle.public_description.trim().slice(0, 217)}...`
        : vehicle.public_description.trim();
    lines.push(excerpt, "");
  }

  lines.push(`👉 View full photos, Vehicle Passport & book a test drive:`);
  lines.push(vehicleUrl);
  if (dealerPhone) {
    lines.push(`📞 Call ${dealershipName}: ${dealerPhone}`);
  }
  lines.push("", hashtagLine);

  return lines.join("\n").trim();
}

function capitalizeWord(value: string | null | undefined): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function buildSmartHashtags(make: string, model: string, customHashtags?: string): string {
  const baseTags = (customHashtags || DEFAULT_SOCIAL_HASHTAGS)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const cleanMake = make.replace(/[^a-zA-Z0-9]/g, "");
  const cleanModel = model.replace(/[^a-zA-Z0-9]/g, "");
  if (cleanMake) baseTags.push(`#${cleanMake}`);
  if (cleanMake && cleanModel) baseTags.push(`#${cleanMake}${cleanModel}`);

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const tag of baseTags) {
    const normalized = tag.startsWith("#") ? tag : `#${tag}`;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(normalized);
  }
  return unique.slice(0, 12).join(" ");
}
