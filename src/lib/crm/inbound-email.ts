const UUID_CAPTURE_REGEX =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

export interface ParsedInboundEmail {
  messageId: string;
  fromEmail: string;
  fromName: string;
  toAddresses: string[];
  subject: string;
  body: string;
  matchedLeadId: string | null;
}

/**
 * Builds the tracked Reply-To address for outbound CRM emails so client replies
 * route automatically back to the exact lead thread via inbound email webhooks.
 *
 * Example: `reply+<lead-uuid>@inbound.carfire.co.uk`
 */
export function buildLeadReplyToAddress(leadId: string): string | undefined {
  const inboundDomain = process.env.CRM_INBOUND_EMAIL_DOMAIN?.trim();
  const safeId = leadId.trim();

  if (inboundDomain) {
    const cleanDomain = inboundDomain.replace(/^@+/, "");
    return `reply+${safeId}@${cleanDomain}`;
  }

  const fallbackSender = process.env.BREVO_SENDER_EMAIL?.trim();
  if (fallbackSender && fallbackSender.includes("@")) {
    return fallbackSender;
  }

  return undefined;
}

/**
 * Extracts a lead UUID from any recipient address using plus-addressing
 * (e.g. `reply+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk`
 * or `lead-<uuid>@inbound...`).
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
export function parseInboundEmailWebhookPayload(payload: unknown): ParsedInboundEmail[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;

  const rawItems: Array<Record<string, unknown>> = Array.isArray(root.items)
    ? (root.items.filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object")))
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

    // Brevo also provides Headers["Delivered-To"] or Headers["To"]
    if (item.Headers && typeof item.Headers === "object") {
      const hdrs = item.Headers as Record<string, unknown>;
      toAddresses.push(
        ...collectRecipients(hdrs["Delivered-To"] ?? hdrs["delivered-to"]),
        ...collectRecipients(hdrs.To ?? hdrs.to)
      );
    }

    const uniqueTo = Array.from(new Set(toAddresses));
    const subject = String(item.Subject ?? item.subject ?? "(No Subject)").trim();

    // Brevo provides ExtractedMarkdownMessage (already stripped of quotes!) as well as RawTextBody/RawHtmlBody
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
    });
  }

  return results;
}
