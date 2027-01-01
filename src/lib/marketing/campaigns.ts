import { createHmac, timingSafeEqual } from "crypto";
import type { CrmContact } from "@/lib/crm/contacts";
import { normalizeContactEmail } from "@/lib/crm/contacts";
import { appendSpamActFooter, normaliseAuMobileToE164 } from "@/lib/crm/sms";

export type BroadcastChannel = "email" | "sms";
export type CampaignTemplateType = "new_stock" | "price_drop" | "weekend_sale";
export type OptOutSource = "link" | "stop_keyword" | "manual";

export interface AudienceFilter {
  interestKeyword?: string;
  source?: string;
  stage?: string;
  excludeWon?: boolean;
}

export interface EligibleBroadcastRecipient {
  contactId: string;
  name: string;
  address: string; // normalized lowercase email or E.164 AU mobile
  matchedInterest?: string;
}

export interface FilteredAudienceResult {
  totalMatched: number;
  eligible: EligibleBroadcastRecipient[];
  skippedOptOut: EligibleBroadcastRecipient[];
  missingContactCount: number;
}

export interface CampaignVehicleSummary {
  id: string;
  year: number;
  make: string;
  model: string;
  variant?: string | null;
  stockNumber: string;
  totalPriceCents: number;
  odometerKm: number;
  bodyType?: string;
  slug?: string;
}

export interface MarketingCampaignRecord {
  id: string;
  dealershipId: string;
  channel: BroadcastChannel;
  name: string;
  subject?: string | null;
  body: string;
  vehicleId?: string | null;
  audienceFilter: AudienceFilter;
  totalRecipients: number;
  sentCount: number;
  skippedOptOut: number;
  failedCount: number;
  status: "draft" | "sending" | "sent" | "partial" | "failed";
  mode: "live" | "sandbox";
  sentAt?: string | null;
  createdAt: string;
}

export interface MarketingOptOutRecord {
  id: string;
  dealershipId: string;
  channel: BroadcastChannel;
  recipient: string;
  reason?: string | null;
  source: OptOutSource;
  createdAt: string;
}

export const MAX_BROADCAST_RECIPIENTS_PER_SEND = 200;

const UNSUBSCRIBE_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 year (Spam Act 2003 requires >= 30 days)

function getUnsubscribeSecret(): string {
  return (
    process.env.UNSUBSCRIBE_TOKEN_SECRET?.trim() ||
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "carfire-dev-unsubscribe-secret-do-not-use-in-prod"
  );
}

/**
 * Normalizes a recipient identifier for Spam Act opt-out storage and lookup.
 * - Email: trimmed lowercase valid non-placeholder address.
 * - SMS: E.164 Australian mobile (+614xxxxxxxx).
 */
export function normalizeOptOutRecipient(
  channel: BroadcastChannel,
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  if (channel === "email") {
    const clean = normalizeContactEmail(raw);
    return clean || null;
  }
  return normaliseAuMobileToE164(raw);
}

export interface UnsubscribeTokenPayload {
  dealershipId: string;
  channel: BroadcastChannel;
  recipient: string;
  exp: number;
}

/**
 * Signs an opaque, tamper-proof HMAC-SHA256 one-click unsubscribe token.
 * Safe to embed in commercial email footers and RFC 8058 List-Unsubscribe headers.
 */
export function signUnsubscribeToken(
  input: Omit<UnsubscribeTokenPayload, "exp">,
  ttlMs: number = UNSUBSCRIBE_TTL_MS
): string {
  const normalized = normalizeOptOutRecipient(input.channel, input.recipient);
  if (!normalized) {
    throw new Error(`Invalid ${input.channel} recipient for unsubscribe token`);
  }
  const payload: UnsubscribeTokenPayload = {
    dealershipId: input.dealershipId.trim(),
    channel: input.channel,
    recipient: normalized,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getUnsubscribeSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Verifies a signed unsubscribe token using constant-time comparison.
 * Returns null if malformed, tampered, or expired.
 */
export function verifyUnsubscribeToken(
  token: string | null | undefined
): UnsubscribeTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getUnsubscribeSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<UnsubscribeTokenPayload>;

    if (
      !parsed ||
      typeof parsed.dealershipId !== "string" ||
      !parsed.dealershipId.trim() ||
      (parsed.channel !== "email" && parsed.channel !== "sms") ||
      typeof parsed.recipient !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Date.now()) return null;

    const normalized = normalizeOptOutRecipient(parsed.channel, parsed.recipient);
    if (!normalized) return null;

    return {
      dealershipId: parsed.dealershipId.trim(),
      channel: parsed.channel,
      recipient: normalized,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(origin: string, token: string): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/api/public/unsubscribe?t=${encodeURIComponent(token)}`;
}

/**
 * Formats AUD Drive-Away cents cleanly for announcements (ACL s 48 primary price).
 */
export function formatDriveAwayAud(totalPriceCents: number): string {
  const dollars = Math.round(Math.max(0, totalPriceCents) / 100);
  return `$${dollars.toLocaleString("en-AU")} Drive Away`;
}

/**
 * Filters, deduplicates, and partitions saved CRM contacts into eligible broadcast recipients
 * vs. Spam Act opted-out recipients vs. contacts missing a valid email/AU mobile.
 */
export function filterBroadcastAudience(params: {
  contacts: CrmContact[];
  channel: BroadcastChannel;
  filter: AudienceFilter;
  optedOutRecipients?: Iterable<string>;
}): FilteredAudienceResult {
  const { contacts, channel, filter } = params;
  const keyword = (filter.interestKeyword || "").trim().toLowerCase();
  const sourceFilter = (filter.source || "all").trim();
  const stageFilter = (filter.stage || "all").trim();
  const excludeWon = Boolean(filter.excludeWon);

  const optedOutSet = new Set<string>();
  if (params.optedOutRecipients) {
    for (const raw of params.optedOutRecipients) {
      const normalized = normalizeOptOutRecipient(channel, raw);
      if (normalized) optedOutSet.add(normalized);
    }
  }

  const seenAddresses = new Set<string>();
  const eligible: EligibleBroadcastRecipient[] = [];
  const skippedOptOut: EligibleBroadcastRecipient[] = [];
  let missingContactCount = 0;

  for (const contact of contacts) {
    if (excludeWon && contact.latestStage === "won") {
      continue;
    }

    if (stageFilter && stageFilter !== "all" && contact.latestStage !== stageFilter) {
      continue;
    }

    if (sourceFilter && sourceFilter !== "all" && !contact.sources.includes(sourceFilter)) {
      continue;
    }

    let matchedInterest: string | undefined = contact.interests[0]?.vehicleTitle;

    if (keyword) {
      const matchingInterest = contact.interests.find((item) => {
        const hay = `${item.vehicleTitle} ${item.vehicleStockNumber || ""} ${item.message || ""}`.toLowerCase();
        return hay.includes(keyword);
      });
      if (!matchingInterest) {
        continue;
      }
      matchedInterest = matchingInterest.vehicleTitle;
    }

    const rawAddress = channel === "email" ? contact.email : contact.phone;
    const normalized = normalizeOptOutRecipient(channel, rawAddress);
    if (!normalized) {
      missingContactCount += 1;
      continue;
    }

    if (seenAddresses.has(normalized)) {
      continue;
    }
    seenAddresses.add(normalized);

    const recipient: EligibleBroadcastRecipient = {
      contactId: contact.id,
      name: (contact.name || "").trim() || "Valued Customer",
      address: normalized,
      matchedInterest,
    };

    if (optedOutSet.has(normalized)) {
      skippedOptOut.push(recipient);
    } else {
      eligible.push(recipient);
    }
  }

  return {
    totalMatched: eligible.length + skippedOptOut.length + missingContactCount,
    eligible,
    skippedOptOut,
    missingContactCount,
  };
}

/**
 * Generates ACL s 48 compliant campaign copy featuring `total_price_cents` as the Drive-Away price.
 */
export function buildVehicleAnnouncementTemplate(params: {
  channel: BroadcastChannel;
  templateType: CampaignTemplateType;
  dealershipName: string;
  vehicle?: CampaignVehicleSummary | null;
  dealershipOrigin?: string;
}): { name: string; subject?: string; body: string } {
  const dealer = params.dealershipName.trim() || "Our Dealership";
  const v = params.vehicle || null;

  if (!v) {
    if (params.channel === "sms") {
      if (params.templateType === "price_drop") {
        return {
          name: "Yard Price Drop Alert",
          body: `${dealer}: Price drops live across selected Drive Away stock this week! View online or reply to book a test drive.`,
        };
      }
      if (params.templateType === "weekend_sale") {
        return {
          name: "Weekend Drive-Away Event",
          body: `${dealer}: Join our Weekend Sale for sharp Drive Away pricing on ready-to-go stock. Reply to book your viewing!`,
        };
      }
      return {
        name: "New Stock Just Arrived",
        body: `${dealer}: Fresh Drive Away stock just landed in our yard! Visit our showroom or reply to book a test drive today.`,
      };
    }

    if (params.templateType === "price_drop") {
      return {
        name: "Yard Price Drop Alert",
        subject: `Price Drops Across Drive-Away Stock at ${dealer}`,
        body: `Hi {{name}},\n\nWe've just reduced Drive Away prices across selected vehicles in our ${dealer} showroom. Every advertised price is Drive Away with no hidden surprises.\n\nReply to this email or call us to arrange a test drive this week.\n\nKind regards,\n${dealer}`,
      };
    }
    if (params.templateType === "weekend_sale") {
      return {
        name: "Weekend Drive-Away Event",
        subject: `Weekend Drive-Away Event at ${dealer}`,
        body: `Hi {{name}},\n\nWe're hosting a Weekend Drive-Away Event at ${dealer} with ready-to-go vehicles available for immediate inspection and test drives.\n\nReply to reserve your preferred time slot.\n\nKind regards,\n${dealer}`,
      };
    }
    return {
      name: "New Stock Just Arrived",
      subject: `New Stock Just Arrived at ${dealer}`,
      body: `Hi {{name}},\n\nFresh vehicles have just arrived at ${dealer}, ready to inspect with transparent Drive Away pricing.\n\nReply to this email or visit our website to book a test drive today.\n\nKind regards,\n${dealer}`,
    };
  }

  const title = `${v.year} ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ""}`.trim();
  const driveAway = formatDriveAwayAud(v.totalPriceCents);
  const kmText = `${Math.round(v.odometerKm || 0).toLocaleString("en-AU")} km`;
  const origin = (params.dealershipOrigin || "").replace(/\/+$/, "");
  const vdpUrl = v.slug && origin ? `${origin}/vehicles/${v.slug}` : "";

  if (params.channel === "sms") {
    const linkPart = vdpUrl ? ` ${vdpUrl}` : "";
    if (params.templateType === "price_drop") {
      return {
        name: `Price Drop: ${title}`,
        body: `${dealer}: Price drop on our ${title} (#${v.stockNumber}, ${kmText}) — now ${driveAway}!${linkPart} Reply to book a test drive.`,
      };
    }
    if (params.templateType === "weekend_sale") {
      return {
        name: `Weekend Pick: ${title}`,
        body: `${dealer}: Weekend pick — ${title} (${kmText}), ${driveAway}.${linkPart} Reply to inspect this weekend!`,
      };
    }
    return {
      name: `New Stock: ${title}`,
      body: `${dealer}: Just arrived! ${title} (#${v.stockNumber}, ${kmText}) — ${driveAway}.${linkPart} Reply to book a test drive.`,
    };
  }

  const linkLine = vdpUrl ? `\nView full vehicle passport & photos: ${vdpUrl}\n` : "\n";

  if (params.templateType === "price_drop") {
    return {
      name: `Price Drop: ${title}`,
      subject: `Price Drop: ${title} — ${driveAway}`,
      body: `Hi {{name}},\n\nGood news! We've just dropped the price on our ${title} (Stock #${v.stockNumber}, ${kmText}).\n\nNew Headline Price: ${driveAway}${linkLine}\nReply to this email to reserve a viewing or book your test drive at ${dealer}.\n\nKind regards,\n${dealer}`,
    };
  }

  if (params.templateType === "weekend_sale") {
    return {
      name: `Weekend Pick: ${title}`,
      subject: `Weekend Feature: ${title} — ${driveAway}`,
      body: `Hi {{name}},\n\nOur featured vehicle for this weekend's event at ${dealer} is the ${title} (Stock #${v.stockNumber}, ${kmText}).\n\nPrice: ${driveAway}${linkLine}\nReply to this email to lock in a test drive slot before it's gone.\n\nKind regards,\n${dealer}`,
    };
  }

  return {
    name: `New Stock: ${title}`,
    subject: `Just Arrived: ${title} — ${driveAway}`,
    body: `Hi {{name}},\n\nWe thought you'd like to be among the first to see our newly arrived ${title} (Stock #${v.stockNumber}, ${kmText}) at ${dealer}.\n\nPrice: ${driveAway}${linkLine}\nReply to this email or give us a call to arrange a test drive.\n\nKind regards,\n${dealer}`,
  };
}

/**
 * Replaces `{{name}}` with recipient's first name (or safe fallback).
 */
export function personalizeMessage(template: string, recipientName: string): string {
  const firstName = (recipientName || "").trim().split(/\s+/)[0] || "there";
  return template.replace(/\{\{\s*name\s*\}\}/gi, firstName);
}

/**
 * Appends Spam Act 2003 sender identification + functional unsubscribe link to plain-text email.
 */
export function appendEmailComplianceFooter(params: {
  textContent: string;
  dealershipName: string;
  dealershipAddress?: string | null;
  unsubscribeUrl: string;
}): string {
  const lines = [
    params.textContent.trim(),
    "",
    "---",
    `Sent by ${params.dealershipName.trim() || "Dealership"}${params.dealershipAddress?.trim() ? ` • ${params.dealershipAddress.trim()}` : ""}.`,
    "You are receiving this email because you previously enquired with our dealership.",
    `Unsubscribe: ${params.unsubscribeUrl}`,
  ];
  return lines.join("\n");
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Renders a clean, Spam Act 2003 compliant HTML email matching the plain-text broadcast body.
 */
export function buildCompliantEmailHtml(params: {
  textContent: string;
  dealershipName: string;
  dealershipAddress?: string | null;
  unsubscribeUrl: string;
  vehicleUrl?: string;
  vehicleTitle?: string;
}): string {
  const safeDealer = escapeHtml(params.dealershipName.trim() || "Dealership");
  const safeAddr = params.dealershipAddress?.trim()
    ? ` &bull; ${escapeHtml(params.dealershipAddress.trim())}`
    : "";
  const safeBody = escapeHtml(params.textContent.trim()).replace(/\n/g, "<br/>");
  const safeUnsub = escapeHtml(params.unsubscribeUrl);

  const ctaBlock =
    params.vehicleUrl && /^https?:\/\//i.test(params.vehicleUrl)
      ? `<p style="margin:24px 0 16px;">
          <a href="${escapeHtml(params.vehicleUrl)}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
            View ${escapeHtml(params.vehicleTitle || "Vehicle Details")}
          </a>
        </p>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="padding:20px 24px;background:#0f172a;color:#ffffff;font-size:16px;font-weight:800;">
      ${safeDealer}
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#1e293b;">
      ${safeBody}
      ${ctaBlock}
    </div>
    <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;line-height:1.5;color:#64748b;">
      Sent by <strong>${safeDealer}</strong>${safeAddr}.<br/>
      You received this message because you previously enquired with our dealership.<br/>
      Don&apos;t want marketing emails? <a href="${safeUnsub}" style="color:#2563eb;text-decoration:underline;">Unsubscribe instantly</a>.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Ensures outbound broadcast SMS includes sender identification (Spam Act s 17)
 * and `Reply STOP to opt out.` (Spam Act s 18).
 */
export function buildCompliantSmsBody(params: {
  body: string;
  dealershipName: string;
}): string {
  const dealer = params.dealershipName.trim() || "Dealership";
  const raw = params.body.trim();
  const withSender = raw.toLowerCase().includes(dealer.toLowerCase())
    ? raw
    : `${dealer}: ${raw}`;
  return appendSpamActFooter(withSender);
}

/**
 * Estimates SMS character length and segment count (GSM-7 standard 160 / 153 concat).
 */
export function getSmsSegmentStats(text: string): {
  length: number;
  segments: number;
  isUnicode: boolean;
} {
  const isUnicode = /[^\x00-\x7F]/.test(text);
  const length = text.length;
  if (length === 0) return { length: 0, segments: 0, isUnicode };
  const singleMax = isUnicode ? 70 : 160;
  const concatMax = isUnicode ? 67 : 153;
  const segments = length <= singleMax ? 1 : Math.ceil(length / concatMax);
  return { length, segments, isUnicode };
}
