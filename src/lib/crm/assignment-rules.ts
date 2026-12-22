export type LeadRuleSource =
  | "website_enquiry"
  | "test_drive_booking"
  | "online_offer"
  | "trade_in"
  | "walk_in"
  | "phone_call";

export type LeadAssignmentMode = "specific_user" | "round_robin";

export interface LeadAssignmentRule {
  id: string;
  dealershipId: string;
  name: string;
  isActive: boolean;
  priority: number;
  matchSource: LeadRuleSource | null;
  matchVehicleCondition: "new" | "used" | null;
  matchBranchId: string | null;
  assignmentMode: LeadAssignmentMode;
  assigneeUserId: string | null;
  assigneeName: string | null;
  roundRobinUserIds: string[];
  lastAssignedIndex: number;
  createdAt: string;
}

export interface IncomingLeadMatchContext {
  source: LeadRuleSource;
  vehicleCondition?: "new" | "used" | null;
  branchId?: string | null;
}

export interface LeadAssignmentResolution {
  ruleId: string;
  ruleName: string;
  assignedUserId: string;
  assignmentMode: LeadAssignmentMode;
  nextRoundRobinIndex?: number;
}

export function normalizeLeadSourceKey(rawSource: string): LeadRuleSource {
  const s = rawSource.trim().toLowerCase();
  if (s.includes("test drive") || s === "test_drive_booking") return "test_drive_booking";
  if (s.includes("offer") || s === "online_offer") return "online_offer";
  if (s.includes("trade") || s === "trade_in") return "trade_in";
  if (s.includes("walk") || s === "walk_in") return "walk_in";
  if (s.includes("phone") || s === "phone_call") return "phone_call";
  return "website_enquiry";
}

/**
 * Pure deterministic CRM auto-assignment rule matcher.
 * Evaluates active rules in ascending priority order (lower priority number runs first)
 * and resolves either a specific team member or the next salesperson in a round-robin pool.
 */
export function evaluateLeadAssignmentRules(params: {
  rules: LeadAssignmentRule[];
  context: IncomingLeadMatchContext;
  eligibleStaffIds: string[];
}): LeadAssignmentResolution | null {
  const activeSorted = params.rules
    .filter((r) => r.isActive)
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.createdAt.localeCompare(b.createdAt);
    });

  for (const rule of activeSorted) {
    if (rule.matchSource && rule.matchSource !== params.context.source) {
      continue;
    }
    if (
      rule.matchVehicleCondition &&
      params.context.vehicleCondition &&
      rule.matchVehicleCondition !== params.context.vehicleCondition
    ) {
      continue;
    }
    if (rule.matchVehicleCondition && !params.context.vehicleCondition) {
      continue;
    }
    if (rule.matchBranchId && rule.matchBranchId !== params.context.branchId) {
      continue;
    }

    if (rule.assignmentMode === "specific_user") {
      if (!rule.assigneeUserId) continue;
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        assignedUserId: rule.assigneeUserId,
        assignmentMode: "specific_user",
      };
    }

    // Round-robin mode
    const pool =
      rule.roundRobinUserIds.length > 0 ? rule.roundRobinUserIds : params.eligibleStaffIds;
    if (pool.length === 0) continue;

    const nextIndex = (Math.max(-1, rule.lastAssignedIndex) + 1) % pool.length;
    return {
      ruleId: rule.id,
      ruleName: rule.name,
      assignedUserId: pool[nextIndex],
      assignmentMode: "round_robin",
      nextRoundRobinIndex: nextIndex,
    };
  }

  return null;
}
