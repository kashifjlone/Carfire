const UUID_CAPTURE_REGEX =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

const GENERIC_LOCAL_PREFIXES = new Set([
  "reply",
  "leads",
  "lead",
  "crm",
  "sales",
  "info",
  "hello",
  "support",
  "contact",
  "enquiries",
  "enquiry",
  "inquiries",
  "noreply",
  "no-reply",
]);

const SUBDOMAIN_STRIP_PREFIXES = ["crm.", "mail.", "inbound.", "reply.", "leads.", "www."];

export interface ParsedInboundEmail {
  messageId: string;
  fromEmail: string;
  fromName: string;
  toAddresses: string[];
  subject: string;
  body: string;
  matchedLeadId: string | null;
  matchedSlug: string | null;
  customDomainCandidates: string[];
}

export interface DealershipInboundConfig {
  platformInboundDomain: string;
  platformInboundAddress: string;
  customInboundSubdomain: string | null;
  customInboundAddress: string | null;
  rootDomain: string | null;
}

/**
 * Strips protocol, paths, and `www.` from a stored dealership domain.
 */
export function normaliseRootDomain(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
  if (!cleaned || !cleaned.includes(".")) return null;
  return cleaned;
}

/**
 * Builds the 3-tier inbound email addresses for a dealership:
 * - Tier 1 (Zero DNS): `<slug>@inbound.carfire.co.uk`
 * - Tier 2 (Forwarding): Dealer forwards `sales@theirdomain.com.au` -> Tier 1 address
 * - Tier 3 (White-Label Custom Domain): `leads@crm.<theirdomain.com.au>` via subdomain MX
 */
export function buildDealershipInboundConfig(params: {
  dealershipSlug?: string | null;
  primaryDomain?: string | null;
  platformInboundDomain?: string | null;
}): DealershipInboundConfig {
  const platformDomain = (
    params.platformInboundDomain ??
    process.env.CRM_INBOUND_EMAIL_DOMAIN ??
    "inbound.carfire.co.uk"
  )
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");

  const safeSlug =
    (params.dealershipSlug || "dealership")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "dealership";

  const rootDomain = normaliseRootDomain(params.primaryDomain);
  const customInboundSubdomain = rootDomain ? `crm.${rootDomain}` : null;
  const customInboundAddress = customInboundSubdomain
    ? `leads@${customInboundSubdomain}`
    : null;

  return {
    platformInboundDomain: platformDomain,
    platformInboundAddress: `${safeSlug}@${platformDomain}`,
    customInboundSubdomain,
    customInboundAddress,
    rootDomain,
  };
}

/**
 * Builds the tracked `Reply-To` address for outbound CRM emails so client replies
 * route automatically back to the exact lead & dealership thread:
 *
 * - With custom inbound subdomain: `reply+<lead-uuid>@crm.southernautos.com.au`
 * - With platform inbound domain + slug: `southern-autos+<lead-uuid>@inbound.carfire.co.uk`
 * - With platform inbound domain only: `reply+<lead-uuid>@inbound.carfire.co.uk`
 * - Fallback: `BREVO_SENDER_EMAIL`
 */
export function buildLeadReplyToAddress(
  leadId: string,
  options?: {
    dealershipSlug?: string | null;
    customInboundDomain?: string | null;
  }
): string | undefined {
  const safeId = leadId.trim();
  const customDomain = options?.customInboundDomain
    ?.trim()
    .toLowerCase()
    .replace(/^@+/, "");

  if (customDomain && customDomain.includes(".")) {
    return `reply+${safeId}@${customDomain}`;
  }

  const inboundDomain = process.env.CRM_INBOUND_EMAIL_DOMAIN?.trim().replace(/^@+/, "");
  if (inboundDomain) {
    const cleanSlug = options?.dealershipSlug
      ?.trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    const prefix = cleanSlug || "reply";
    return `${prefix}+${safeId}@${inboundDomain}`;
  }

  const fallbackSender = process.env.BREVO_SENDER_EMAIL?.trim();
  if (fallbackSender && fallbackSender.includes("@")) {
    return fallbackSender;
  }

  return undefined;
}

/**
 * Extracts a lead UUID from any recipient address using plus-addressing
 * (e.g. `southern-autos+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk`
 * or `reply+<uuid>@crm.dealer.com.au`).
 */
export function extractLeadIdFromRecipients(recipients: string[]): string | null {
  for (const addr of recipients) {
    const localPart = (addr.split("@")[0] || "").trim();
    if (!localPart) continue;
    const match = localPart.match(UUID_CAPTURE_REGEX);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

/**
 * Extracts a dealership slug from platform-inbound recipients like:
 * - `southern-autos@inbound.carfire.co.uk` -> `"southern-autos"`
 * - `southern-autos+<lead-uuid>@inbound.carfire.co.uk` -> `"southern-autos"`
 *
 * Ignores generic prefixes like `reply`, `sales`, `info`, `leads`.
 */
export function extractDealershipSlugFromRecipients(
  recipients: string[],
  platformInboundDomain?: string | null
): string | null {
  const expectedDomain = (
    platformInboundDomain ??
    process.env.CRM_INBOUND_EMAIL_DOMAIN ??
    ""
  )
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");

  for (const addr of recipients) {
    const [rawLocal, rawDomain] = addr.toLowerCase().split("@");
    if (!rawLocal || !rawDomain) continue;

    // If platformInboundDomain is configured, only treat addresses on that domain as slug-routed
    if (expectedDomain && rawDomain !== expectedDomain) continue;

    const baseLocal = rawLocal.split("+")[0]?.trim() || "";
    if (!baseLocal || GENERIC_LOCAL_PREFIXES.has(baseLocal)) continue;
    if (UUID_CAPTURE_REGEX.test(baseLocal)) continue;

    if (/^[a-z0-9][a-z0-9-]{1,62}$/.test(baseLocal)) {
      return baseLocal;
    }
  }
  return null;
}

/**
 * Extracts candidate custom dealership domains from recipient addresses
 * (excluding the shared platform inbound domain).
 *
 * For `leads@crm.southernautos.com.au`, returns `["crm.southernautos.com.au", "southernautos.com.au"]`
 * so the webhook can match either `dealership_domains.hostname` or `dealerships.primary_domain`.
 */
export function extractCustomDomainCandidatesFromRecipients(
  recipients: string[],
  platformInboundDomain?: string | null
): string[] {
  const platformDomain = (
    platformInboundDomain ??
    process.env.CRM_INBOUND_EMAIL_DOMAIN ??
    ""
  )
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");

  const candidates = new Set<string>();

  for (const addr of recipients) {
    const domain = (addr.split("@")[1] || "").trim().toLowerCase();
    if (!domain || !domain.includes(".")) continue;
    if (platformDomain && domain === platformDomain) continue;

    candidates.add(domain);

    for (const prefix of SUBDOMAIN_STRIP_PREFIXES) {
      if (domain.startsWith(prefix)) {
        const stripped = domain.slice(prefix.length);
        if (stripped.includes(".")) {
          candidates.add(stripped);
        }
      }
    }
  }

  return Array.from(candidates);
}

/**
 * Parses an email header value like `"Liam Cooper <liam@example.com>"` or `{ Address, Name }`
 * into normalized `{ email, name }`.
 */
export function parseEmailAddressField(raw: unknown): { email: string; name: string } {
  if (!raw) return { email: "", name: "" };

  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const email = String(obj.Address || obj.address || obj.email || obj.Email || "")
      .trim()
      .toLowerCase();
    const name = String(obj.Name || obj.name || "").trim();
    return { email, name };
  }

  const str = String(raw).trim();
  const angleMatch = str.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: (angleMatch[1] || "").trim(),
      email: (angleMatch[2] || "").trim().toLowerCase(),
    };
  }

  const plainEmailMatch = str.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return {
    email: plainEmailMatch ? plainEmailMatch[0].toLowerCase() : "",
    name: "",
  };
}

/**
 * Strips quoted reply history ("On Tue, ... wrote:", "> ...", "-----Original Message-----")
 * and converts HTML-only emails into clean plain text so CRM chat bubbles stay crisp.
 */
export function stripEmailQuotedReply(rawText?: string | null, rawHtml?: string | null): string {
  let text = (rawText || "").replace(/\r\n/g, "\n").trim();

  if (!text && rawHtml) {
    text = rawHtml
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  if (!text) return "";

  const lines = text.split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (
      /^On .+wrote:\s*$/i.test(trimmed) ||
      /^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed) ||
      /^From:\s.+@/i.test(trimmed) ||
      /^Sent from my (iPhone|iPad|Galaxy|Android)/i.test(trimmed)
    ) {
      break;
    }
    if (trimmed.startsWith(">")) {
      continue;
    }
    kept.push(line);
  }

  const cleaned = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return cleaned || text.slice(0, 2000);
}

function collectRecipients(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => parseEmailAddressField(entry).email)
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((part) => parseEmailAddressField(part).email)
      .filter(Boolean);
  }
  const single = parseEmailAddressField(raw).email;
  return single ? [single] : [];
}

/**
 * Normalizes inbound email webhook payloads from:
 * - Brevo Inbound Parsing (`{ items: [{ From, To, Subject, RawTextBody, RawHtmlBody, MessageId }] }`)
 * - Resend / Postmark / Mailgun / Cloudflare Email Workers / Generic JSON
 *   (`{ from, to, subject, text, html, messageId }`)
 */
export function parseInboundEmailWebhookPayload(
  payload: unknown,
  platformInboundDomain?: string | null
): ParsedInboundEmail[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;

  const rawItems: Array<Record<string, unknown>> = Array.isArray(root.items)
    ? root.items.filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    : [root];

  const results: ParsedInboundEmail[] = [];

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const item = rawItems[idx];

    const fromParsed = parseEmailAddressField(
      item.From ?? item.from ?? item.sender ?? item.Sender
    );
    if (!fromParsed.email) continue;

    const toAddresses = [
      ...collectRecipients(item.To ?? item.to),
      ...collectRecipients(item.DeliveredTo ?? item["Delivered-To"] ?? item.recipient),
      ...collectRecipients(item.Cc ?? item.cc),
    ];

    // Brevo also provides Headers["Delivered-To"], Headers["X-Forwarded-To"], or Headers["To"]
    if (item.Headers && typeof item.Headers === "object") {
      const hdrs = item.Headers as Record<string, unknown>;
      toAddresses.push(
        ...collectRecipients(hdrs["Delivered-To"] ?? hdrs["delivered-to"]),
        ...collectRecipients(hdrs["X-Forwarded-To"] ?? hdrs["x-forwarded-to"]),
        ...collectRecipients(hdrs.To ?? hdrs.to)
      );
    }

    const uniqueTo = Array.from(new Set(toAddresses));
    const subject = String(item.Subject ?? item.subject ?? "(No Subject)").trim();

    const brevoExtracted =
      typeof item.ExtractedMarkdownMessage === "string"
        ? item.ExtractedMarkdownMessage.trim()
        : "";
    const rawText =
      brevoExtracted ||
      String(
        item.RawTextBody ??
          item.TextBody ??
          item.text ??
          item["body-plain"] ??
          item.body ??
          ""
      );
    const rawHtml = String(
      item.RawHtmlBody ?? item.HtmlBody ?? item.html ?? item["body-html"] ?? ""
    );

    const body = stripEmailQuotedReply(rawText, rawHtml);
    if (!body) continue;

    const messageId = String(
      item.MessageId ?? item.messageId ?? item.Uuid ?? `inbound-${Date.now()}-${idx}`
    );

    results.push({
      messageId,
      fromEmail: fromParsed.email,
      fromName: fromParsed.name || fromParsed.email.split("@")[0] || "Buyer",
      toAddresses: uniqueTo,
      subject,
      body: body.slice(0, 4000),
      matchedLeadId: extractLeadIdFromRecipients(uniqueTo),
      matchedSlug: extractDealershipSlugFromRecipients(uniqueTo, platformInboundDomain),
      customDomainCandidates: extractCustomDomainCandidatesFromRecipients(
        uniqueTo,
        platformInboundDomain
      ),
    });
  }

  return results;
}
