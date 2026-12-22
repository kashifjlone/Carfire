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
