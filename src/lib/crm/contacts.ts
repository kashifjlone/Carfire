import type { LeadItem } from "@/components/admin/LeadsKanban";

export interface RawCustomerRecord {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CrmContactInterest {
  leadId: string;
  vehicleId?: string;
  vehicleStockNumber?: string;
  vehicleTitle: string;
  source: string;
  stage: LeadItem["stage"];
  createdAt: string;
  message?: string;
}

export interface CrmContact {
  id: string;
  customerId?: string;
  name: string;
  email: string;
  phone: string;
  sources: string[];
  interests: CrmContactInterest[];
  leadIds: string[];
  leadCount: number;
  latestLeadId?: string;
  latestStage?: LeadItem["stage"];
  latestActivityAt: string;
  createdAt: string;
}

const PLACEHOLDER_EMAIL_REGEX = /@(walkin|customer)\.local$/i;

/**
 * Returns true if an email address is a synthetic local placeholder rather than a real buyer email.
 */
export function isPlaceholderContactEmail(email?: string | null): boolean {
  const trimmed = (email || "").trim();
  if (!trimmed) return true;
  return PLACEHOLDER_EMAIL_REGEX.test(trimmed);
}

/**
 * Normalizes a contact email to lowercase trimmed form, returning "" for blank or placeholder values.
 */
export function normalizeContactEmail(email?: string | null): string {
  const trimmed = (email || "").trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@") || PLACEHOLDER_EMAIL_REGEX.test(trimmed)) {
    return "";
  }
  return trimmed;
}

/**
 * Normalizes Australian & international phone numbers into a stable digit key for contact deduplication.
 * Example: "+61 412 345 678" and "0412 345 678" both normalize to "0412345678".
 */
export function normalizeContactPhone(phone?: string | null): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length < 6) return "";
  if (digits.startsWith("61") && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function parseTimestamp(value?: string | null): number {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function pickNewerIso(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return parseTimestamp(b) > parseTimestamp(a) ? b : a;
}

function pickOlderIso(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  const ta = parseTimestamp(a);
  const tb = parseTimestamp(b);
  if (ta === 0) return b;
  if (tb === 0) return a;
  return tb < ta ? b : a;
}

/**
 * Builds a unified, deduplicated Contact List by merging saved `public.customers` records
 * with CRM `leads` (including manual phone/walk-in leads and inbound buyer enquiries),
 * attaching every car of interest linked to each contact.
 */
export function buildContactsFromRecords(params: {
  customers?: RawCustomerRecord[];
  leads: LeadItem[];
}): CrmContact[] {
  const customers = params.customers || [];
  const leads = params.leads || [];

  const contacts: CrmContact[] = [];
  const byCustomerId = new Map<string, CrmContact>();
  const byEmail = new Map<string, CrmContact>();
  const byPhone = new Map<string, CrmContact>();

  const indexContact = (contact: CrmContact) => {
    if (contact.customerId) byCustomerId.set(contact.customerId, contact);
    const emailKey = normalizeContactEmail(contact.email);
    if (emailKey) byEmail.set(emailKey, contact);
    const phoneKey = normalizeContactPhone(contact.phone);
    if (phoneKey) byPhone.set(phoneKey, contact);
  };

  const findExisting = (candidate: {
    customerId?: string;
    email?: string | null;
    phone?: string | null;
  }): CrmContact | undefined => {
    if (candidate.customerId && byCustomerId.has(candidate.customerId)) {
      return byCustomerId.get(candidate.customerId);
    }
    const emailKey = normalizeContactEmail(candidate.email);
    if (emailKey && byEmail.has(emailKey)) {
      return byEmail.get(emailKey);
    }
    const phoneKey = normalizeContactPhone(candidate.phone);
    if (phoneKey && byPhone.has(phoneKey)) {
      return byPhone.get(phoneKey);
    }
    return undefined;
  };

  // 1. Seed from persisted `customers` records first
  for (const cust of customers) {
    const cleanEmail = normalizeContactEmail(cust.email);
    const cleanPhone = (cust.phone || "").trim();
    const cleanName = (cust.name || "").trim() || cleanEmail || cleanPhone || "Customer";

    const existing = findExisting({
      customerId: cust.id,
      email: cleanEmail,
      phone: cleanPhone,
    });

    if (existing) {
      if (!existing.customerId) existing.customerId = cust.id;
      if (!existing.email && cleanEmail) existing.email = cleanEmail;
      if (!existing.phone && cleanPhone) existing.phone = cleanPhone;
      if (existing.name === "Website Buyer" && cleanName !== "Website Buyer") {
        existing.name = cleanName;
      }
      existing.createdAt = pickOlderIso(existing.createdAt, cust.createdAt);
      existing.latestActivityAt = pickNewerIso(
        existing.latestActivityAt,
        cust.updatedAt || cust.createdAt
      );
      indexContact(existing);
      continue;
    }

    const contact: CrmContact = {
      id: cust.id,
      customerId: cust.id,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      sources: [],
      interests: [],
      leadIds: [],
      leadCount: 0,
      latestActivityAt: cust.updatedAt || cust.createdAt,
      createdAt: cust.createdAt,
    };
    contacts.push(contact);
    indexContact(contact);
  }

  // 2. Merge all leads (sorted newest-first so latestLeadId / latestStage reflect the newest enquiry)
  const sortedLeads = [...leads].sort(
    (a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt)
  );

  for (const lead of sortedLeads) {
    const cleanEmail = normalizeContactEmail(lead.email);
    const cleanPhone = (lead.phone || "").trim();
    const cleanName = (lead.name || "").trim() || cleanEmail || cleanPhone || "Website Buyer";

    let contact = findExisting({
      customerId: lead.customerId,
      email: cleanEmail,
      phone: cleanPhone,
    });

    if (!contact) {
      contact = {
        id: lead.customerId || `contact-${lead.id}`,
        customerId: lead.customerId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        sources: [],
        interests: [],
        leadIds: [],
        leadCount: 0,
        latestActivityAt: lead.createdAt,
        createdAt: lead.createdAt,
      };
      contacts.push(contact);
    } else {
      if (!contact.customerId && lead.customerId) contact.customerId = lead.customerId;
      if (!contact.email && cleanEmail) contact.email = cleanEmail;
      if (!contact.phone && cleanPhone) contact.phone = cleanPhone;
      if (
        (contact.name === "Website Buyer" || contact.name === "Customer") &&
        cleanName !== "Website Buyer"
      ) {
        contact.name = cleanName;
      }
      contact.createdAt = pickOlderIso(contact.createdAt, lead.createdAt);
      contact.latestActivityAt = pickNewerIso(contact.latestActivityAt, lead.createdAt);
    }

    indexContact(contact);

    if (!contact.leadIds.includes(lead.id)) {
      contact.leadIds.push(lead.id);
      contact.leadCount += 1;
    }

    if (!contact.latestLeadId) {
      contact.latestLeadId = lead.id;
      contact.latestStage = lead.stage;
    }

    const source = (lead.source || "").trim();
    if (source && !contact.sources.includes(source)) {
      contact.sources.push(source);
    }

    const vehicleTitle = (lead.vehicleTitle || "").trim();
    if (vehicleTitle) {
      const alreadyListed = contact.interests.some(
        (item) =>
          item.leadId === lead.id ||
          (lead.vehicleId && item.vehicleId === lead.vehicleId) ||
          item.vehicleTitle.toLowerCase() === vehicleTitle.toLowerCase()
      );
      if (!alreadyListed) {
        contact.interests.push({
          leadId: lead.id,
          vehicleId: lead.vehicleId,
          vehicleStockNumber: lead.vehicleStockNumber,
          vehicleTitle,
          source: source || "Website Enquiry",
          stage: lead.stage,
          createdAt: lead.createdAt,
          message: lead.message,
        });
      }
    }
  }

  return contacts.sort(
    (a, b) => parseTimestamp(b.latestActivityAt) - parseTimestamp(a.latestActivityAt)
  );
}

/**
 * Filters contacts by free-text query (matching name, phone, email, source, or any interested vehicle)
 * and optional source filter.
 */
export function filterContacts(
  contacts: CrmContact[],
  query: string,
  sourceFilter: string = "all"
): CrmContact[] {
  const q = query.trim().toLowerCase();
  const qDigits = query.replace(/\D/g, "");

  return contacts.filter((contact) => {
    if (sourceFilter !== "all" && !contact.sources.includes(sourceFilter)) {
      return false;
    }
    if (!q) return true;

    const vehiclesText = contact.interests
      .map((i) => `${i.vehicleTitle} ${i.vehicleStockNumber || ""}`)
      .join(" ");
    const haystack = `${contact.name} ${contact.email} ${contact.phone} ${contact.sources.join(" ")} ${vehiclesText}`.toLowerCase();

    if (haystack.includes(q)) return true;
    if (qDigits.length >= 4 && normalizeContactPhone(contact.phone).includes(qDigits)) {
      return true;
    }
    return false;
  });
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a clean, formula-injection-safe CSV export of the CRM Contacts list including car interests.
 */
export function buildContactsCsv(contacts: CrmContact[]): string {
  const headers = [
    "Name",
    "Phone",
    "Email",
    "Vehicles of Interest",
    "Sources",
    "Total Leads",
    "Latest Stage",
    "Last Activity",
  ];

  const rows = contacts.map((c) => {
    const cars =
      c.interests.length > 0
        ? c.interests
            .map((i) =>
              i.vehicleStockNumber
                ? `${i.vehicleTitle} (#${i.vehicleStockNumber})`
                : i.vehicleTitle
            )
            .join("; ")
        : "General Enquiry";

    return [
      c.name,
      c.phone,
      c.email,
      cars,
      c.sources.join("; "),
      String(c.leadCount),
      c.latestStage || "contact_only",
      c.latestActivityAt,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}
