import { createHmac, timingSafeEqual } from "crypto";

export interface MetaLeadgenWebhookNotification {
  pageId: string;
  leadgenId: string;
  formId: string | null;
  adId: string | null;
  createdTime: number | null;
}

export interface MetaLeadFieldEntry {
  name: string;
  values?: string[];
}

export interface ParsedMetaLeadAd {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  vehicleQuery: string | null;
  customAnswers: Array<{ question: string; answer: string }>;
  rawMap: Record<string, string>;
}

/**
 * Verifies Meta's `X-Hub-Signature-256` HMAC-SHA256 header against the raw request body
 * using constant-time comparison to prevent spoofed webhook payloads.
 */
export function verifyMetaWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  appSecret: string;
}): boolean {
  const { rawBody, signatureHeader, appSecret } = params;
  if (!signatureHeader || !appSecret) return false;
  const trimmed = signatureHeader.trim();
  if (!trimmed.toLowerCase().startsWith("sha256=")) return false;

  const providedHex = trimmed.slice(7).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  const providedBuf = Buffer.from(providedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Constant-time check for Meta's GET `hub.verify_token` webhook subscription handshake.
 */
export function verifyMetaWebhookToken(
  providedToken: string | null | undefined,
  expectedToken: string | null | undefined
): boolean {
  if (!providedToken || !expectedToken) return false;
  const a = Buffer.from(providedToken.trim(), "utf8");
  const b = Buffer.from(expectedToken.trim(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Extracts all `leadgen` change notifications from a Meta Page webhook POST payload.
 */
export function extractLeadgenNotifications(
  payload: unknown
): MetaLeadgenWebhookNotification[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as {
    object?: unknown;
    entry?: Array<{
      id?: unknown;
      changes?: Array<{
        field?: unknown;
        value?: {
          page_id?: unknown;
          leadgen_id?: unknown;
          form_id?: unknown;
          ad_id?: unknown;
          created_time?: unknown;
        };
      }>;
    }>;
  };

  if (root.object !== "page" || !Array.isArray(root.entry)) return [];

  const notifications: MetaLeadgenWebhookNotification[] = [];
  const seenLeadgenIds = new Set<string>();

  for (const entry of root.entry) {
    const entryPageId = entry?.id ? String(entry.id).trim() : "";
    if (!Array.isArray(entry?.changes)) continue;

    for (const change of entry.changes) {
      if (change?.field !== "leadgen" || !change.value) continue;
      const val = change.value;
      const pageId = val.page_id ? String(val.page_id).trim() : entryPageId;
      const leadgenId = val.leadgen_id ? String(val.leadgen_id).trim() : "";
      if (!pageId || !leadgenId || seenLeadgenIds.has(leadgenId)) continue;

      seenLeadgenIds.add(leadgenId);
      notifications.push({
        pageId,
        leadgenId,
        formId: val.form_id ? String(val.form_id).trim() : null,
        adId: val.ad_id ? String(val.ad_id).trim() : null,
        createdTime:
          typeof val.created_time === "number"
            ? val.created_time
            : typeof val.created_time === "string" && /^\d+$/.test(val.created_time)
            ? Number(val.created_time)
            : null,
      });
    }
  }

  return notifications;
}

function prettifyFieldLabel(rawKey: string): string {
  return rawKey
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Normalizes Meta Lead Ad `field_data` arrays (standard + custom Australian dealer questions)
 * into clean buyer contact details, vehicle query hints, and Q&A summary pairs.
 */
export function parseMetaLeadFieldData(
  fieldData: MetaLeadFieldEntry[] | null | undefined,
  fallbackHints?: { adName?: string | null; formName?: string | null }
): ParsedMetaLeadAd {
  const rawMap: Record<string, string> = {};
  const customAnswers: Array<{ question: string; answer: string }> = [];

  let fullName = "";
  let firstName = "";
  let lastName = "";
  let email = "";
  let phone = "";
  let vehicleQuery: string | null = null;

  for (const field of fieldData || []) {
    if (!field?.name) continue;
    const key = field.name.trim().toLowerCase();
    const joinedVal = (field.values || [])
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join(", ");
    if (!joinedVal) continue;

    rawMap[key] = joinedVal;

    if (key === "full_name" || key === "name" || key === "buyer_name") {
      fullName = joinedVal;
    } else if (key === "first_name" || key === "given_name") {
      firstName = joinedVal;
    } else if (key === "last_name" || key === "family_name" || key === "surname") {
      lastName = joinedVal;
    } else if (key === "email" || key === "work_email" || key.includes("email")) {
      if (!email) email = joinedVal;
    } else if (
      key === "phone_number" ||
      key === "phone" ||
      key === "mobile" ||
      key === "work_phone_number" ||
      key.includes("phone") ||
      key.includes("mobile")
    ) {
      if (!phone) phone = joinedVal;
    } else if (
      key.includes("vehicle") ||
      key.includes("car") ||
      key.includes("model") ||
      key.includes("stock") ||
      key.includes("vin")
    ) {
      if (!vehicleQuery) vehicleQuery = joinedVal;
      customAnswers.push({ question: prettifyFieldLabel(field.name), answer: joinedVal });
    } else {
      customAnswers.push({ question: prettifyFieldLabel(field.name), answer: joinedVal });
    }
  }

  const combinedName = fullName || `${firstName} ${lastName}`.trim() || "Meta Lead Buyer";
  const resolvedVehicleQuery =
    vehicleQuery || fallbackHints?.adName?.trim() || fallbackHints?.formName?.trim() || null;

  return {
    buyerName: combinedName,
    buyerEmail: email,
    buyerPhone: phone,
    vehicleQuery: resolvedVehicleQuery,
    customAnswers,
    rawMap,
  };
}

/**
 * Best-effort tenant-scoped vehicle matching from a Meta Lead Ad's vehicle answer,
 * ad name, or stock number (e.g. "#S1044" or "2019 Ford Ranger Wildtrak").
 */
export function matchTenantVehicleForMetaLead<
  T extends {
    id: string;
    branch_id?: string | null;
    stock_number: string;
    year: number;
    make: string;
    model: string;
    variant?: string | null;
    condition?: string | null;
  }
>(vehicles: T[], searchTexts: Array<string | null | undefined>): T | null {
  const combined = searchTexts
    .filter((s): s is string => Boolean(s && s.trim()))
    .join(" ")
    .toLowerCase();

  if (!combined || vehicles.length === 0) return null;

  // 1. Exact stock number match (e.g. S1044 or #S1044)
  for (const v of vehicles) {
    const stock = v.stock_number?.trim().toLowerCase();
    if (stock && stock.length >= 3) {
      const escaped = stock.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(combined)) {
        return v;
      }
    }
  }

  // 2. Score by year + make + model + variant token match
  let bestVehicle: T | null = null;
  let bestScore = 0;
  for (const v of vehicles) {
    let score = 0;
    const make = v.make.toLowerCase();
    const model = v.model.toLowerCase();
    if (make && combined.includes(make)) score += 2;
    if (model && combined.includes(model)) score += 3;
    if (combined.includes(String(v.year))) score += 1;
    if (v.variant && combined.includes(v.variant.toLowerCase())) score += 1;

    // Require at least make + model match (score >= 5) to avoid false links
    if (score >= 5 && score > bestScore) {
      bestScore = score;
      bestVehicle = v;
    }
  }

  return bestVehicle;
}

/**
 * Builds a clean, structured CRM activity note for an ingested Facebook or Instagram Lead Ad.
 */
export function buildMetaLeadAdActivityNote(params: {
  platform: "facebook" | "instagram";
  parsed: ParsedMetaLeadAd;
  campaignName?: string | null;
  adName?: string | null;
  formName?: string | null;
  matchedVehicleTitle?: string | null;
}): string {
  const sourceLabel =
    params.platform === "instagram" ? "Instagram Lead Ad" : "Facebook Lead Ad";

  const metaParts: string[] = [`Source: ${sourceLabel}`];
  if (params.matchedVehicleTitle) {
    metaParts.push(`Vehicle: ${params.matchedVehicleTitle}`);
  }
  if (params.campaignName) {
    metaParts.push(`Campaign: ${params.campaignName}`);
  }
  if (params.adName) {
    metaParts.push(`Ad: ${params.adName}`);
  }
  if (params.formName) {
    metaParts.push(`Form: ${params.formName}`);
  }

  const lines: string[] = [metaParts.join(" • ")];
  if (params.parsed.customAnswers.length > 0) {
    lines.push("");
    for (const qa of params.parsed.customAnswers.slice(0, 10)) {
      lines.push(`${qa.question}: ${qa.answer}`);
    }
  }

  return lines.join("\n").trim();
}
