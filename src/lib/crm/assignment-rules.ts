export type LeadRuleSource =
  | "website_enquiry"
  | "test_drive_booking"
  | "online_offer"
  | "trade_in"
  | "walk_in"
  | "phone_call";

export type LeadRuleStage =
  | "new"
  | "contacted"
  | "test_drive_booked"
  | "negotiating"
  | "won"
  | "lost";

export type LeadAssignmentMode = "specific_user" | "round_robin" | "least_loaded";

export type CrmTeamColor = "blue" | "emerald" | "amber" | "purple" | "indigo" | "rose";

export interface CrmTeam {
  id: string;
  dealershipId: string;
  name: string;
  description?: string | null;
  color: CrmTeamColor;
  memberUserIds: string[];
  createdAt: string;
}

export interface LeadAssignmentRule {
  id: string;
  dealershipId: string;
  name: string;
  isActive: boolean;
  priority: number;
  matchSource: LeadRuleSource | null;
  matchStage: LeadRuleStage | null;
  matchVehicleCondition: "new" | "used" | null;
  matchBranchId: string | null;
  teamId: string | null;
  assignmentMode: LeadAssignmentMode;
  assigneeUserId: string | null;
  assigneeName: string | null;
  roundRobinUserIds: string[];
  lastAssignedIndex: number;
  createdAt: string;
}

export interface IncomingLeadMatchContext {
  source?: LeadRuleSource | null;
  stage?: LeadRuleStage | null;
  vehicleCondition?: "new" | "used" | null;
  branchId?: string | null;
}

export interface LeadAssignmentResolution {
  ruleId: string;
  ruleName: string;
  assignedUserId: string;
  assignmentMode: LeadAssignmentMode;
  teamId?: string | null;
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
 * across Lead Source, Pipeline Stage, Vehicle Condition, and Branch, resolving via:
 * - `specific_user`: directly to one salesperson
 * - `round_robin`: even 1-by-1 rotation across a CRM Team or staff pool
 * - `least_loaded`: assigns to the team member with the fewest open leads
 */
export function evaluateLeadAssignmentRules(params: {
  rules: LeadAssignmentRule[];
  context: IncomingLeadMatchContext;
  eligibleStaffIds: string[];
  teams?: CrmTeam[];
  activeLeadCounts?: Record<string, number>;
  /** When true (used on stage transitions), only rules with an explicit `matchStage` are evaluated. */
  onlyStageRules?: boolean;
}): LeadAssignmentResolution | null {
  const activeSorted = params.rules
    .filter((r) => r.isActive)
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.createdAt.localeCompare(b.createdAt);
    });

  const teamsById = new Map<string, CrmTeam>();
  for (const t of params.teams || []) {
    teamsById.set(t.id, t);
  }
  const eligibleSet = new Set(params.eligibleStaffIds);

  for (const rule of activeSorted) {
    if (params.onlyStageRules && !rule.matchStage) {
      continue;
    }

    if (rule.matchStage) {
      if (!params.context.stage || rule.matchStage !== params.context.stage) {
        continue;
      }
    }

    if (rule.matchSource) {
      if (!params.context.source || rule.matchSource !== params.context.source) {
        continue;
      }
    }

    if (rule.matchVehicleCondition) {
      if (
        !params.context.vehicleCondition ||
        rule.matchVehicleCondition !== params.context.vehicleCondition
      ) {
        continue;
      }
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
        teamId: rule.teamId,
      };
    }

    // Resolve pool: CRM Team members -> custom rule pool -> all eligible staff
    let pool: string[] = [];
    if (rule.teamId && teamsById.has(rule.teamId)) {
      const teamMembers = teamsById.get(rule.teamId)!.memberUserIds;
      const filtered =
        eligibleSet.size > 0
          ? teamMembers.filter((id) => eligibleSet.has(id))
          : teamMembers;
      pool = filtered.length > 0 ? filtered : teamMembers;
    } else if (rule.roundRobinUserIds.length > 0) {
      pool = rule.roundRobinUserIds;
    } else {
      pool = params.eligibleStaffIds;
    }

    if (pool.length === 0) continue;

    if (rule.assignmentMode === "least_loaded") {
      const counts = params.activeLeadCounts || {};
      let chosen = pool[0];
      let minCount = counts[chosen] ?? 0;
      for (let i = 1; i < pool.length; i++) {
        const candidate = pool[i];
        const candidateCount = counts[candidate] ?? 0;
        if (candidateCount < minCount) {
          chosen = candidate;
          minCount = candidateCount;
        }
      }
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        assignedUserId: chosen,
        assignmentMode: "least_loaded",
        teamId: rule.teamId,
      };
    }

    // Round-robin mode
    const nextIndex = (Math.max(-1, rule.lastAssignedIndex) + 1) % pool.length;
    return {
      ruleId: rule.id,
      ruleName: rule.name,
      assignedUserId: pool[nextIndex],
      assignmentMode: "round_robin",
      teamId: rule.teamId,
      nextRoundRobinIndex: nextIndex,
    };
  }

  return null;
}
