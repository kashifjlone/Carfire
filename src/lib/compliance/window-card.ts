import QRCode from "qrcode";
import type { Vehicle } from "@/lib/types/inventory";
import type { AustralianState, StatutoryWarrantyResult } from "@/lib/types/compliance";
import { calculateStatutoryWarranty } from "@/lib/compliance/warranty-calculator";

export interface WindowCardDealerInfo {
  dealershipName: string;
  licenceNumber: string;
  phone: string;
  address: string;
  state: AustralianState;
  baseUrl?: string;
}

export interface WindowCardData {
  formTitle: string;
  licenceLabel: string;
  vdpUrl: string;
  passportUrl: string;
  warranty: StatutoryWarrantyResult;
  ppsrBuyerCopy: string;
  hasClearPpsr: boolean;
}

const DEFAULT_BASE_URL = "https://carfire-australia.vercel.app";

/**
 * Builds the canonical Vehicle Detail Page URL encoded into the windscreen QR code.
 */
export function buildVehicleVdpUrl(slug: string, baseUrl: string = DEFAULT_BASE_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanSlug = slug.replace(/^\/+/, "");
  return `${cleanBase}/vehicles/${cleanSlug}`;
}

/**
 * Builds the public QR Vehicle Passport URL for windscreen scan verification.
 */
export function buildVehiclePassportUrl(slug: string, baseUrl: string = DEFAULT_BASE_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanSlug = slug.replace(/^\/+/, "");
  return `${cleanBase}/passport/${cleanSlug}`;
}

/**
 * Computes state-specific statutory windscreen notice metadata and buyer-safe
 * PPSR & ACL s 48 copy for a vehicle.
 */
export function buildWindowCardData(
  vehicle: Pick<
    Vehicle,
    "slug" | "year" | "odometer_km" | "body_type" | "ppsr_status" | "ppsr_checked_at" | "statutory_warranty_class"
  >,
  dealer: WindowCardDealerInfo,
  currentYear?: number
): WindowCardData {
  const warranty = calculateStatutoryWarranty({
    state: dealer.state,
    year: vehicle.year,
    odometerKm: vehicle.odometer_km,
    currentYear,
    bodyType: vehicle.body_type,
  });

  const formTitleByState: Record<AustralianState, string> = {
    NSW: "NSW Fair Trading • Form 5 Dealer's Notice (Windscreen)",
    VIC: "Consumer Affairs Victoria • Form 4 Particulars Notice",
    QLD: "QLD Office of Fair Trading • Form 12 Statutory Notice",
    WA: "WA Motor Vehicle Dealers Act • Statutory Windscreen Notice",
    SA: "SA Second-hand Vehicle Dealers Act • Form 1 Notice",
    ACT: "ACT Fair Trading • Motor Vehicle Sale Notice",
    TAS: "TAS Motor Vehicle Traders Act • Windscreen Notice",
    NT: "NT Consumer Affairs • Motor Vehicle Particulars Notice",
  };

  const licencePrefixByState: Record<AustralianState, string> = {
    NSW: "NSW MD",
    VIC: "VIC LMCT",
    QLD: "QLD Licence",
    WA: "WA MD",
    SA: "SA MVD",
    ACT: "ACT Licence",
    TAS: "TAS LMCT",
    NT: "NT LMVD",
  };

  const hasClearPpsr = vehicle.ppsr_status === "clear";
  const checkedDateLabel = vehicle.ppsr_checked_at
    ? new Date(vehicle.ppsr_checked_at).toLocaleDateString("en-AU")
    : new Date().toLocaleDateString("en-AU");

  // MASTER_SPEC §8.3: Never output "Guaranteed Clear Title" or "PPSR Certified" on buyer-facing copy.
  const ppsrBuyerCopy = hasClearPpsr
    ? `PPSR search completed on ${checkedDateLabel} — No written-off or security interests recorded.`
    : "PPSR check pending — Ask dealer staff for current PPSR & NEVDIS certificate prior to purchase.";

  return {
    formTitle: formTitleByState[dealer.state],
    licenceLabel: `${licencePrefixByState[dealer.state]} #${dealer.licenceNumber}`,
    vdpUrl: buildVehicleVdpUrl(vehicle.slug, dealer.baseUrl),
    passportUrl: buildVehiclePassportUrl(vehicle.slug, dealer.baseUrl),
    warranty,
    ppsrBuyerCopy,
    hasClearPpsr,
  };
}

/**
 * Generates an SVG QR code string for the given VDP URL.
 * Works both on server (Vitest / SSR) and client with zero network calls.
 */
export async function generateQrCodeSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    width: 160,
    margin: 1,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}
