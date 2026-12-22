"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { fetchTenantTeamMembers } from "@/lib/supabase/queries";
import {
  evaluateLeadAssignmentRules,
  normalizeLeadSourceKey,
  type CrmTeam,
  type CrmTeamColor,
  type LeadAssignmentMode,
  type LeadAssignmentRule,
  type LeadRuleSource,
  type LeadRuleStage,
} from "@/lib/crm/assignment-rules";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const globalRuleStore = globalThis as unknown as {
  inMemoryAssignmentRules?: LeadAssignmentRule[];
  inMemoryCrmTeams?: CrmTeam[];
};

function getMemoryRules(dealershipId: string): LeadAssignmentRule[] {
  if (!globalRuleStore.inMemoryAssignmentRules) {
    globalRuleStore.inMemoryAssignmentRules = [];
  }
  return globalRuleStore.inMemoryAssignmentRules.filter((r) => r.dealershipId === dealershipId);
}

function getMemoryTeams(dealershipId: string): CrmTeam[] {
  if (!globalRuleStore.inMemoryCrmTeams) {
    globalRuleStore.inMemoryCrmTeams = [];
  }
  return globalRuleStore.inMemoryCrmTeams.filter((t) => t.dealershipId === dealershipId);
}

const CreateTeamSchema = z.object({
  dealershipId: z.string().uuid("Invalid dealership ID"),
  name: z.string().trim().min(2, "Team name is required").max(80),
  description: z.string().trim().max(200).optional().default(""),
  color: z
    .enum(["blue", "emerald", "amber", "purple", "indigo", "rose"])
    .optional()
    .default("blue"),
  memberUserIds: z.array(z.string()).optional().default([]),
});

const CreateRuleSchema = z.object({
  dealershipId: z.string().uuid("Invalid dealership ID"),
  name: z.string().trim().min(2, "Rule name is required").max(100),
  priority: z.number().int().min(1).max(999).default(100),
  matchSource: z
    .enum([
      "website_enquiry",
      "test_drive_booking",
      "online_offer",
      "trade_in",
      "walk_in",
      "phone_call",
    ])
    .nullable()
    .optional()
    .default(null),
  matchStage: z
    .enum(["new", "contacted", "test_drive_booked", "negotiating", "won", "lost"])
    .nullable()
    .optional()
    .default(null),
  matchVehicleCondition: z.enum(["new", "used"]).nullable().optional().default(null),
  matchBranchId: z.string().uuid().nullable().optional().default(null),
  teamId: z.string().nullable().optional().default(null),
  assignmentMode: z
    .enum(["specific_user", "round_robin", "least_loaded"])
    .default("round_robin"),
  assigneeUserId: z.string().nullable().optional().default(null),
  assigneeName: z.string().nullable().optional().default(null),
  roundRobinUserIds: z.array(z.string()).optional().default([]),
});

function mapDbRowToTeam(row: Record<string, unknown>): CrmTeam {
  return {
    id: String(row.id),
    dealershipId: String(row.dealership_id),
    name: String(row.name),
    description: row.description ? String(row.description) : null,
    color: (row.color as CrmTeamColor) || "blue",
    memberUserIds: Array.isArray(row.member_user_ids)
      ? row.member_user_ids.map(String)
      : [],
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapDbRowToRule(row: Record<string, unknown>): LeadAssignmentRule {
  const rawMode = String(row.assignment_mode || "specific_user");
  const assignmentMode: LeadAssignmentMode =
    rawMode === "round_robin" || rawMode === "least_loaded" ? rawMode : "specific_user";

  return {
    id: String(row.id),
    dealershipId: String(row.dealership_id),
    name: String(row.name),
    isActive: Boolean(row.is_active),
    priority: Number(row.priority ?? 100),
    matchSource: (row.match_source as LeadRuleSource | null) || null,
    matchStage: (row.match_stage as LeadRuleStage | null) || null,
    matchVehicleCondition: (row.match_vehicle_condition as "new" | "used" | null) || null,
    matchBranchId: row.match_branch_id ? String(row.match_branch_id) : null,
    teamId: row.team_id ? String(row.team_id) : null,
    assignmentMode,
    assigneeUserId: row.assignee_user_id ? String(row.assignee_user_id) : null,
    assigneeName: row.assignee_name ? String(row.assignee_name) : null,
    roundRobinUserIds: Array.isArray(row.round_robin_user_ids)
      ? row.round_robin_user_ids.map(String)
      : [],
    lastAssignedIndex: Number(row.last_assigned_index ?? -1),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

/* =========================== CRM TEAMS ACTIONS =========================== */

export async function fetchCrmTeamsAction(
  dealershipId: string
): Promise<{ success: boolean; teams: CrmTeam[] }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) return { success: false, teams: [] };

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { success: true, teams: getMemoryTeams(dealershipId) };
  }

  try {
    const { data, error } = await admin
      .from("crm_teams")
      .select("*")
      .eq("dealership_id", dealershipId)
      .order("created_at", { ascending: true });

    if (error || !data) {
      return { success: true, teams: getMemoryTeams(dealershipId) };
    }
    return {
      success: true,
      teams: data.map((row) => mapDbRowToTeam(row as Record<string, unknown>)),
    };
  } catch {
    return { success: true, teams: getMemoryTeams(dealershipId) };
  }
}

export async function createCrmTeamAction(rawInput: unknown): Promise<{
  success: boolean;
  team?: CrmTeam;
  error?: string;
}> {
  const parsed = CreateTeamSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid team details.",
    };
  }

  const input = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], input.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const validMemberUuids = input.memberUserIds.filter((id) => UUID_REGEX.test(id));
  const admin = createServiceRoleClient();

  if (!admin || process.env.NODE_ENV === "test") {
    const team: CrmTeam = {
      id: `team-${Date.now()}`,
      dealershipId: input.dealershipId,
      name: input.name,
      description: input.description || null,
      color: input.color,
      memberUserIds: input.memberUserIds,
      createdAt: new Date().toISOString(),
    };
    if (!globalRuleStore.inMemoryCrmTeams) {
      globalRuleStore.inMemoryCrmTeams = [];
    }
    globalRuleStore.inMemoryCrmTeams.push(team);
    return { success: true, team };
  }

  const { data, error } = await admin
    .from("crm_teams")
    .insert({
      dealership_id: input.dealershipId,
      name: input.name,
      description: input.description || null,
      color: input.color,
      member_user_ids: validMemberUuids,
    })
    .select("*")
    .single();

  if (error || !data) {
    return {
      success: false,
      error:
        error?.message ||
        "Failed to create CRM team. Please apply the crm_teams migration in Supabase.",
    };
  }

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }

  return { success: true, team: mapDbRowToTeam(data as Record<string, unknown>) };
}

export async function updateCrmTeamMembersAction(params: {
  dealershipId: string;
  teamId: string;
  memberUserIds: string[];
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.teamId)) {
    const target = (globalRuleStore.inMemoryCrmTeams || []).find(
      (t) => t.id === params.teamId
    );
    if (target) target.memberUserIds = params.memberUserIds;
    return { success: true };
  }

  const admin = createServiceRoleClient();
  if (!admin) return { success: false, error: "Database unavailable." };

  const validMemberUuids = params.memberUserIds.filter((id) => UUID_REGEX.test(id));
  const { error } = await admin
    .from("crm_teams")
    .update({
      member_user_ids: validMemberUuids,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.teamId)
    .eq("dealership_id", params.dealershipId);

  if (error) return { success: false, error: error.message };

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

export async function deleteCrmTeamAction(params: {
  dealershipId: string;
  teamId: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.teamId)) {
    globalRuleStore.inMemoryCrmTeams = (globalRuleStore.inMemoryCrmTeams || []).filter(
      (t) => t.id !== params.teamId
    );
    return { success: true };
  }

  const admin = createServiceRoleClient();
  if (!admin) return { success: false, error: "Database unavailable." };

  const { error } = await admin
    .from("crm_teams")
    .delete()
    .eq("id", params.teamId)
    .eq("dealership_id", params.dealershipId);

  if (error) return { success: false, error: error.message };

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

/* =========================== ROUTING RULES ACTIONS =========================== */

export async function fetchLeadAssignmentRulesAction(
  dealershipId: string
): Promise<{ success: boolean; rules: LeadAssignmentRule[] }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
  if (!rbac.authorized) return { success: false, rules: [] };

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return { success: true, rules: getMemoryRules(dealershipId) };
  }

  try {
    const { data, error } = await admin
      .from("lead_assignment_rules")
      .select("*")
      .eq("dealership_id", dealershipId)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true });

    if (error || !data) {
      return { success: true, rules: getMemoryRules(dealershipId) };
    }
    return {
      success: true,
      rules: data.map((row) => mapDbRowToRule(row as Record<string, unknown>)),
    };
  } catch {
    return { success: true, rules: getMemoryRules(dealershipId) };
  }
}

export async function createLeadAssignmentRuleAction(rawInput: unknown): Promise<{
  success: boolean;
  rule?: LeadAssignmentRule;
  error?: string;
}> {
  const parsed = CreateRuleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid rule details.",
    };
  }

  const input = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin", "manager"], input.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (input.assignmentMode === "specific_user" && !input.assigneeUserId) {
    return { success: false, error: "Please select a team member for this rule." };
  }

  const validAssigneeUuid =
    input.assigneeUserId && UUID_REGEX.test(input.assigneeUserId)
      ? input.assigneeUserId
      : null;
  const validTeamUuid =
    input.teamId && UUID_REGEX.test(input.teamId) ? input.teamId : null;
  const validRoundRobinUuids = input.roundRobinUserIds.filter((id) => UUID_REGEX.test(id));

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    const rule: LeadAssignmentRule = {
      id: `rule-${Date.now()}`,
      dealershipId: input.dealershipId,
      name: input.name,
      isActive: true,
      priority: input.priority,
      matchSource: input.matchSource,
      matchStage: input.matchStage,
      matchVehicleCondition: input.matchVehicleCondition,
      matchBranchId: input.matchBranchId,
      teamId: input.teamId,
      assignmentMode: input.assignmentMode,
      assigneeUserId: input.assigneeUserId,
      assigneeName: input.assigneeName,
      roundRobinUserIds: input.roundRobinUserIds,
      lastAssignedIndex: -1,
      createdAt: new Date().toISOString(),
    };
    if (!globalRuleStore.inMemoryAssignmentRules) {
      globalRuleStore.inMemoryAssignmentRules = [];
    }
    globalRuleStore.inMemoryAssignmentRules.push(rule);
    return { success: true, rule };
  }

  const { data, error } = await admin
    .from("lead_assignment_rules")
    .insert({
      dealership_id: input.dealershipId,
      name: input.name,
      is_active: true,
      priority: input.priority,
      match_source: input.matchSource,
      match_stage: input.matchStage,
      match_vehicle_condition: input.matchVehicleCondition,
      match_branch_id: input.matchBranchId,
      team_id: validTeamUuid,
      assignment_mode: input.assignmentMode,
      assignee_user_id: validAssigneeUuid,
      assignee_name: input.assigneeName,
      round_robin_user_ids: validRoundRobinUuids,
      last_assigned_index: -1,
    })
    .select("*")
    .single();

  if (error || !data) {
    return {
      success: false,
      error:
        error?.message ||
        "Failed to save assignment rule. Ensure the latest CRM routing migration is applied.",
    };
  }

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }

  return {
    success: true,
    rule: mapDbRowToRule(data as Record<string, unknown>),
  };
}

export async function toggleLeadAssignmentRuleAction(params: {
  dealershipId: string;
  ruleId: string;
  isActive: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.ruleId)) {
    const target = (globalRuleStore.inMemoryAssignmentRules || []).find(
      (r) => r.id === params.ruleId
    );
    if (target) target.isActive = params.isActive;
    return { success: true };
  }

  const admin = createServiceRoleClient();
  if (!admin) return { success: false, error: "Database unavailable." };

  const { error } = await admin
    .from("lead_assignment_rules")
    .update({ is_active: params.isActive, updated_at: new Date().toISOString() })
    .eq("id", params.ruleId)
    .eq("dealership_id", params.dealershipId);

  if (error) return { success: false, error: error.message };

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

export async function deleteLeadAssignmentRuleAction(params: {
  dealershipId: string;
  ruleId: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin", "manager"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  if (!UUID_REGEX.test(params.ruleId)) {
    globalRuleStore.inMemoryAssignmentRules = (
      globalRuleStore.inMemoryAssignmentRules || []
    ).filter((r) => r.id !== params.ruleId);
    return { success: true };
  }

  const admin = createServiceRoleClient();
  if (!admin) return { success: false, error: "Database unavailable." };

  const { error } = await admin
    .from("lead_assignment_rules")
    .delete()
    .eq("id", params.ruleId)
    .eq("dealership_id", params.dealershipId);

  if (error) return { success: false, error: error.message };

  try {
    revalidatePath("/admin/leads");
  } catch {
    // Non-blocking
  }
  return { success: true };
}

/**
 * Internal server helper called during lead creation AND stage transitions
 * to automatically assign/hand off a lead based on active CRM Teams & Routing Rules.
 */
export async function resolveAutoAssigneeForLead(params: {
  dealershipId: string;
  rawSource?: string;
  stage?: LeadRuleStage;
  vehicleId?: string;
  onlyStageRules?: boolean;
}): Promise<{
  assignedUserId: string;
  assigneeName: string;
  assigneeEmail?: string;
  ruleName: string;
  teamName?: string;
} | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const [{ data: ruleRows }, { data: teamRows }, members] = await Promise.all([
      admin
        .from("lead_assignment_rules")
        .select("*")
        .eq("dealership_id", params.dealershipId)
        .eq("is_active", true)
        .order("priority", { ascending: true })
        .order("created_at", { ascending: true }),
      admin
        .from("crm_teams")
        .select("*")
        .eq("dealership_id", params.dealershipId),
      fetchTenantTeamMembers(params.dealershipId),
    ]);

    const eligibleStaff = members.filter(
      (m) =>
        m.status === "active" &&
        ["sales", "manager", "admin", "owner"].includes(m.role) &&
        UUID_REGEX.test(m.id)
    );

    // Zero-config Solo Dealer mode on new lead creation only (never override on stage change)
    if (!ruleRows || ruleRows.length === 0) {
      if (!params.onlyStageRules && eligibleStaff.length === 1) {
        const soloOwner = eligibleStaff[0];
        return {
          assignedUserId: soloOwner.id,
          assigneeName: soloOwner.name,
          assigneeEmail: soloOwner.email || undefined,
          ruleName: "Solo Dealer Auto-Route",
        };
      }
      return null;
    }

    let vehicleCondition: "new" | "used" | null = null;
    let branchId: string | null = null;
    if (params.vehicleId && UUID_REGEX.test(params.vehicleId)) {
      const { data: veh } = await admin
        .from("vehicles")
        .select("condition, branch_id")
        .eq("id", params.vehicleId)
        .eq("dealership_id", params.dealershipId)
        .maybeSingle();
      if (veh) {
        vehicleCondition = veh.condition === "new" ? "new" : "used";
        branchId = veh.branch_id ? String(veh.branch_id) : null;
      }
    }

    const rules = ruleRows.map((row) => mapDbRowToRule(row as Record<string, unknown>));
    const teams = (teamRows || []).map((row) =>
      mapDbRowToTeam(row as Record<string, unknown>)
    );

    // Load open active lead counts only if any rule uses least_loaded strategy
    const activeLeadCounts: Record<string, number> = {};
    if (rules.some((r) => r.assignmentMode === "least_loaded")) {
      const { data: openLeads } = await admin
        .from("leads")
        .select("assigned_user_id")
        .eq("dealership_id", params.dealershipId)
        .in("stage", ["new", "contacted", "test_drive_booked", "negotiating"])
        .not("assigned_user_id", "is", null);
      for (const row of openLeads || []) {
        const uid = String(row.assigned_user_id);
        activeLeadCounts[uid] = (activeLeadCounts[uid] || 0) + 1;
      }
    }

    const resolution = evaluateLeadAssignmentRules({
      rules,
      teams,
      activeLeadCounts,
      onlyStageRules: params.onlyStageRules,
      context: {
        source: params.rawSource ? normalizeLeadSourceKey(params.rawSource) : null,
        stage: params.stage || "new",
        vehicleCondition,
        branchId,
      },
      eligibleStaffIds: eligibleStaff.map((m) => m.id),
    });

    if (!resolution) return null;

    if (
      resolution.assignmentMode === "round_robin" &&
      typeof resolution.nextRoundRobinIndex === "number"
    ) {
      await admin
        .from("lead_assignment_rules")
        .update({
          last_assigned_index: resolution.nextRoundRobinIndex,
          updated_at: new Date().toISOString(),
        })
        .eq("id", resolution.ruleId)
        .eq("dealership_id", params.dealershipId);
    }

    const matchedRule = rules.find((r) => r.id === resolution.ruleId);
    const matchedTeam = resolution.teamId
      ? teams.find((t) => t.id === resolution.teamId)
      : undefined;
    const staffMember = members.find((m) => m.id === resolution.assignedUserId);
    const assigneeName =
      staffMember?.name || matchedRule?.assigneeName || "Assigned Team Member";

    return {
      assignedUserId: resolution.assignedUserId,
      assigneeName,
      assigneeEmail: staffMember?.email || undefined,
      ruleName: resolution.ruleName,
      teamName: matchedTeam?.name,
    };
  } catch {
    return null;
  }
}
