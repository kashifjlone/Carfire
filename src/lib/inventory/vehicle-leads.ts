import type { Vehicle } from "@/lib/types/inventory";
import type { LeadItem } from "@/components/admin/LeadsKanban";

export type VehicleLeadInquiryType =
  | "offer"
  | "test_drive"
  | "trade_in"
  | "finance"
  | "general_enquiry";

export type VehicleLeadModalFilter =
  | "all"
  | "general_enquiry"
  | "offer"
  | "negotiating"
  | "other";

export interface ExtractedOffer {
  formatted: string;
  cents: number;
}

export interface ClassifiedVehicleLead {
  lead: LeadItem;
  inquiryType: VehicleLeadInquiryType;
  inquiryTypeLabel: string;
  isNegotiating: boolean;
  hasOffer: boolean;
  offer: ExtractedOffer | null;
  stageLabel: string;
}

export interface VehicleLeadsSummary {
  total: number;
  generalEnquiries: number;
  offers: number;
  negotiating: number;
  testDrives: number;
  tradeIns: number;
  financeEnquiries: number;
  highestOffer: ExtractedOffer | null;
  items: ClassifiedVehicleLead[];
}

export const LEAD_STAGE_META: Record<
  LeadItem["stage"],
  { label: string; badgeClass: string; dotClass: string }
> = {
  new: {
    label: "New",
    badgeClass: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    dotClass: "bg-blue-500",
  },
  contacted: {
    label: "Contacted",
    badgeClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  test_drive_booked: {
    label: "Test Drive",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  negotiating: {
    label: "Negotiating",
    badgeClass: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
    dotClass: "bg-purple-500",
  },
  won: {
    label: "Won / Sold",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  lost: {
    label: "Lost",
    badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    dotClass: "bg-slate-400",
  },
};

export const INQUIRY_TYPE_META: Record<
  VehicleLeadInquiryType,
  { label: string; badgeClass: string }
> = {
  offer: {
    label: "Buyer Offer",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  general_enquiry: {
    label: "General Enquiry",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
  test_drive: {
    label: "Test Drive",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  },
  trade_in: {
    label: "Trade-In",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  finance: {
    label: "Finance Enquiry",
    badgeClass:
      "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800",
  },
};

/**
 * Extracts a structured buyer offer amount (in AUD) from a lead message or activity note.
 * Recognises storefront offer logs (`BUYER OFFER: $32,500 Drive Away`) as well as
 * natural dealer/buyer phrasing (`offered $31,000`, `offer of $29,500`).
 */
export function extractOfferAmount(text?: string | null): ExtractedOffer | null {
  if (!text) return null;
  const patterns = [
    /BUYER OFFER:\s*\$\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\b(?:buyer\s+)?offer(?:ed|ing)?(?:\s+(?:of|at|is|:))?\s*\$\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\bcounter(?:ed|-offer)?(?:\s+(?:of|at|with|:))?\s*\$\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const numeric = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(numeric) && numeric > 0) {
        const cents = Math.round(numeric * 100);
        const formatted = `$${Math.round(numeric).toLocaleString("en-AU")}`;
        return { formatted, cents };
      }
    }
  }
  return null;
}

/**
 * Classifies a single CRM lead by inquiry type (Offer, General Enquiry, Test Drive,
 * Trade-In, Finance) and whether active negotiations are underway.
 */
export function classifyVehicleLead(lead: LeadItem): ClassifiedVehicleLead {
  const source = (lead.source || "").trim();
  const combinedText = [lead.message, lead.latestNote].filter(Boolean).join(" • ");
  const offer =
    extractOfferAmount(lead.latestNote) || extractOfferAmount(lead.message);

  let inquiryType: VehicleLeadInquiryType = "general_enquiry";

  if (/offer/i.test(source) || /BUYER OFFER:/i.test(combinedText) || offer !== null) {
    inquiryType = "offer";
  } else if (
    /test\s*drive/i.test(source) ||
    /Test Drive Requested/i.test(combinedText) ||
    lead.stage === "test_drive_booked"
  ) {
    inquiryType = "test_drive";
  } else if (/trade[\s-]*in/i.test(source) || /trade[\s-]*in/i.test(combinedText)) {
    inquiryType = "trade_in";
  } else if (/finance/i.test(source) || /finance quote|repayment/i.test(combinedText)) {
    inquiryType = "finance";
  }

  const isNegotiating = lead.stage === "negotiating";
  const hasOffer = inquiryType === "offer" || offer !== null;

  return {
    lead,
    inquiryType,
    inquiryTypeLabel: INQUIRY_TYPE_META[inquiryType].label,
    isNegotiating,
    hasOffer,
    offer,
    stageLabel: LEAD_STAGE_META[lead.stage]?.label || lead.stage,
  };
}

function normalizeText(value?: string | null): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function getLeadTimestamp(createdAt: string): number {
  const ts = new Date(createdAt).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

/**
 * Groups CRM leads onto their corresponding inventory vehicles.
 * Priority:
 *  1. Authoritative `lead.vehicleId === vehicle.id`
 *  2. Normalized `lead.vehicleStockNumber === vehicle.stock_number`
 *  3. Title fallback (only when vehicleId & stock number are absent, e.g. demo/manual leads)
 */
export function groupLeadsByVehicle(
  vehicles: Vehicle[],
  leads: LeadItem[]
): Record<string, VehicleLeadsSummary> {
  const vehicleIds = new Set(vehicles.map((v) => v.id));
  const stockToVehicleId = new Map<string, string>();
  const fullTitleToVehicleId = new Map<string, string>();
  const baseTitleCounts = new Map<string, number>();
  const baseTitleToVehicleId = new Map<string, string>();

  for (const v of vehicles) {
    const stockKey = normalizeText(v.stock_number);
    if (stockKey) stockToVehicleId.set(stockKey, v.id);

    const baseTitle = normalizeText(`${v.year} ${v.make} ${v.model}`);
    const fullTitle = normalizeText(
      `${v.year} ${v.make} ${v.model} ${v.variant || ""}`
    );
    if (fullTitle) fullTitleToVehicleId.set(fullTitle, v.id);
    if (baseTitle) {
      baseTitleCounts.set(baseTitle, (baseTitleCounts.get(baseTitle) || 0) + 1);
      baseTitleToVehicleId.set(baseTitle, v.id);
    }
  }

  const buckets = new Map<string, LeadItem[]>();

  for (const lead of leads) {
    let matchedVehicleId: string | null = null;

    if (lead.vehicleId && vehicleIds.has(lead.vehicleId)) {
      matchedVehicleId = lead.vehicleId;
    } else if (!lead.vehicleId && lead.vehicleStockNumber) {
      matchedVehicleId =
        stockToVehicleId.get(normalizeText(lead.vehicleStockNumber)) || null;
    } else if (!lead.vehicleId && !lead.vehicleStockNumber && lead.vehicleTitle) {
      const normalizedTitle = normalizeText(lead.vehicleTitle);
      matchedVehicleId = fullTitleToVehicleId.get(normalizedTitle) || null;
      if (!matchedVehicleId) {
        for (const [baseTitle, vid] of baseTitleToVehicleId.entries()) {
          if (
            (baseTitleCounts.get(baseTitle) || 0) === 1 &&
            (normalizedTitle === baseTitle || normalizedTitle.startsWith(`${baseTitle} `))
          ) {
            matchedVehicleId = vid;
            break;
          }
        }
      }
    }

    if (!matchedVehicleId) continue;
    const existing = buckets.get(matchedVehicleId) || [];
    existing.push(lead);
    buckets.set(matchedVehicleId, existing);
  }

  const result: Record<string, VehicleLeadsSummary> = {};

  for (const [vehicleId, matchedLeads] of buckets.entries()) {
    const sortedLeads = [...matchedLeads].sort(
      (a, b) => getLeadTimestamp(b.createdAt) - getLeadTimestamp(a.createdAt)
    );
    const items = sortedLeads.map(classifyVehicleLead);

    let generalEnquiries = 0;
    let offers = 0;
    let negotiating = 0;
    let testDrives = 0;
    let tradeIns = 0;
    let financeEnquiries = 0;
    let highestOffer: ExtractedOffer | null = null;

    for (const item of items) {
      if (item.isNegotiating) negotiating += 1;
      if (item.hasOffer) offers += 1;
      if (item.offer && (!highestOffer || item.offer.cents > highestOffer.cents)) {
        highestOffer = item.offer;
      }
      switch (item.inquiryType) {
        case "general_enquiry":
          generalEnquiries += 1;
          break;
        case "test_drive":
          testDrives += 1;
          break;
        case "trade_in":
          tradeIns += 1;
          break;
        case "finance":
          financeEnquiries += 1;
          break;
        case "offer":
          break;
      }
    }

    result[vehicleId] = {
      total: items.length,
      generalEnquiries,
      offers,
      negotiating,
      testDrives,
      tradeIns,
      financeEnquiries,
      highestOffer,
      items,
    };
  }

  return result;
}

/**
 * Filters classified vehicle leads by the active tab inside VehicleLeadsModal.
 */
export function filterClassifiedLeads(
  items: ClassifiedVehicleLead[],
  filter: VehicleLeadModalFilter
): ClassifiedVehicleLead[] {
  switch (filter) {
    case "general_enquiry":
      return items.filter((item) => item.inquiryType === "general_enquiry");
    case "offer":
      return items.filter((item) => item.hasOffer);
    case "negotiating":
      return items.filter((item) => item.isNegotiating);
    case "other":
      return items.filter(
        (item) =>
          item.inquiryType === "test_drive" ||
          item.inquiryType === "trade_in" ||
          item.inquiryType === "finance"
      );
    case "all":
    default:
      return items;
  }
}
