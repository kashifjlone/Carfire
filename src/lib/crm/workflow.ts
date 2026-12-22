export type CrmOwnerFilter = "all" | "mine" | "unassigned" | (string & {});

export interface CrmTeamMode {
  isTeamMode: boolean;
  canManageRules: boolean;
  defaultOwnerFilter: "all" | "mine";
}

export interface LeadSlaBadge {
  level: "ok" | "warning" | "critical";
  label?: string;
  waitingMinutes: number;
}

/**
 * Determines whether the CRM should render in Solo Dealer mode (clean, zero-config)
 * or Multi-Team mode (ownership filters, Claim button, Auto-Assign rules).
 */
export function getCrmTeamMode(params: {
  staffCount: number;
  currentUserRole?: string;
}): CrmTeamMode {
  const isTeamMode = params.staffCount > 1;
  const role = (params.currentUserRole || "owner").toLowerCase();
  // Owners/Admins/Managers can always configure CRM Teams & Routing Rules upfront
  const canManageRules = ["owner", "admin", "manager"].includes(role);
  const defaultOwnerFilter: "all" | "mine" =
    isTeamMode && role === "sales" ? "mine" : "all";

  return {
    isTeamMode,
    canManageRules,
    defaultOwnerFilter,
  };
}

/**
 * Evaluates speed-to-lead SLA status for untouched "new" leads.
 * - < 30 min: ok
 * - 30..119 min: warning (amber)
 * - >= 120 min: critical (rose)
 */
export function getLeadSlaBadge(
  stage: string,
  createdAt: string,
  nowMs: number = Date.now()
): LeadSlaBadge {
  if (stage !== "new") {
    return { level: "ok", waitingMinutes: 0 };
  }

  const createdTs = new Date(createdAt).getTime();
  if (Number.isNaN(createdTs)) {
    return { level: "ok", waitingMinutes: 0 };
  }

  const waitingMinutes = Math.max(0, Math.floor((nowMs - createdTs) / 60_000));

  if (waitingMinutes >= 120) {
    const hrs = Math.floor(waitingMinutes / 60);
    const label = hrs >= 24 ? `Waiting ${Math.floor(hrs / 24)}d+` : `Waiting ${hrs}h+`;
    return { level: "critical", label, waitingMinutes };
  }

  if (waitingMinutes >= 30) {
    return { level: "warning", label: `Waiting ${waitingMinutes}m`, waitingMinutes };
  }

  return { level: "ok", waitingMinutes };
}

/**
 * Filters a lead against the active ownership scope ("all", "mine", "unassigned", or a specific staff UUID).
 */
export function matchesOwnerFilter(params: {
  assignedUserId?: string;
  ownerFilter: CrmOwnerFilter;
  currentUserId?: string;
}): boolean {
  const { assignedUserId, ownerFilter, currentUserId } = params;
  if (ownerFilter === "all") return true;
  if (ownerFilter === "unassigned") return !assignedUserId;
  if (ownerFilter === "mine") {
    return Boolean(currentUserId && assignedUserId === currentUserId);
  }
  return assignedUserId === ownerFilter;
}

/**
 * Checks whether a lead has a usable phone number (at least 6 digits).
 */
export function hasLeadPhone(phone?: string | null): boolean {
  if (!phone) return false;
  return phone.replace(/\D/g, "").length >= 6;
}

/**
 * Builds a prefilled Australian WhatsApp deep-link for replying to a CRM lead.
 * Returns null if the lead has no usable phone number.
 */
export function buildLeadWhatsAppReplyUrl(lead: {
  name: string;
  phone?: string | null;
  vehicleTitle?: string | null;
  dealershipName?: string | null;
}): string | null {
  const digits = (lead.phone || "").replace(/\D/g, "");
  if (digits.length < 6) return null;
  const intl = digits.startsWith("0") ? `61${digits.slice(1)}` : digits;
  const dealer = lead.dealershipName?.trim();
  const text = lead.vehicleTitle
    ? `Hi ${lead.name}, thanks for your enquiry on the ${lead.vehicleTitle}${
        dealer ? ` at ${dealer}` : ""
      }. How can we help?`
    : `Hi ${lead.name}, thanks for contacting ${
        dealer || "our dealership team"
      }. How can we help?`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

/**
 * Builds a prefilled mailto: link for replying to a CRM lead via email.
 * Returns null if the lead has no valid email address.
 */
export function buildLeadEmailReplyHref(lead: {
  name: string;
  email?: string | null;
  vehicleTitle?: string | null;
  dealershipName?: string | null;
}): string | null {
  const email = (lead.email || "").trim();
  if (!email || !email.includes("@")) return null;
  const subject = lead.vehicleTitle
    ? `Re: ${lead.vehicleTitle}`
    : "Your Vehicle Enquiry";
  const dealer = lead.dealershipName?.trim();
  const body = lead.vehicleTitle
    ? `Hi ${lead.name},\n\nThanks for your enquiry on the ${lead.vehicleTitle}${
        dealer ? ` at ${dealer}` : ""
      }. How can we help?\n`
    : `Hi ${lead.name},\n\nThanks for contacting ${
        dealer || "our dealership team"
      }. How can we help?\n`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

