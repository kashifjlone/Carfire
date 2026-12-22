"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenantRole } from "@/lib/auth/rbac";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { fetchTenantTeamMembers } from "@/lib/supabase/queries";
import {
  evaluateLeadAssignmentRules,
  normalizeLeadSourceKey,
  type LeadAssignmentRule,
  type LeadRuleSource,
} from "@/lib/crm/assignment-rules";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const globalRuleStore = globalThis as unknown as {
  inMemoryAssignmentRules?: LeadAssignmentRule[];
};

function getMemoryRules(dealershipId: string): LeadAssignmentRule[] {
  if (!globalRuleStore.inMemoryAssignmentRules) {
    globalRuleStore.inMemoryAssignmentRules = [];
  }
  return globalRuleStore.inMemoryAssignmentRules.filter((r) => r.dealershipId === dealershipId);
}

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
  matchVehicleCondition: z.enum(["new", "used"]).nullable().optional().default(null),
  matchBranchId: z.string().uuid().nullable().optional().default(null),
  assignmentMode: z.enum(["specific_user", "round_robin"]).default("specific_user"),
  assigneeUserId: z.string().nullable().optional().default(null),
  assigneeName: z.string().nullable().optional().default(null),
  roundRobinUserIds: z.array(z.string()).optional().default([]),
});

function mapDbRowToRule(row: Record<string, unknown>): LeadAssignmentRule {
  return {
    id: String(row.id),
    dealershipId: String(row.dealership_id),
    name: String(row.name),
    isActive: Boolean(row.is_active),
    priority: Number(row.priority ?? 100),
    matchSource: (row.match_source as LeadRuleSource | null) || null,
    matchVehicleCondition: (row.match_vehicle_condition as "new" | "used" | null) || null,
    matchBranchId: row.match_branch_id ? String(row.match_branch_id) : null,
    assignmentMode:
      row.assignment_mode === "round_robin" ? "round_robin" : "specific_user",
    assigneeUserId: row.assignee_user_id ? String(row.assignee_user_id) : null,
    assigneeName: row.assignee_name ? String(row.assignee_name) : null,
    roundRobinUserIds: Array.isArray(row.round_robin_user_ids)
      ? row.round_robin_user_ids.map(String)
      : [],
    lastAssignedIndex: Number(row.last_assigned_index ?? -1),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

/**
 * Fetches all lead auto-assignment rules for the dealership.
 */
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

/**
 * Creates a new CRM lead auto-assignment rule (Owner / Admin / Manager).
 */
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
      matchVehicleCondition: input.matchVehicleCondition,
      matchBranchId: input.matchBranchId,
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
      match_vehicle_condition: input.matchVehicleCondition,
      match_branch_id: input.matchBranchId,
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
        "Failed to save assignment rule. Ensure the lead_assignment_rules migration is applied.",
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

/**
 * Toggles a rule active/paused.
 */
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

/**
 * Deletes an assignment rule.
 */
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
 * Internal server helper called during lead creation (Website Enquiry, Test Drive,
 * Online Offer, Walk-In/Phone) to automatically assign a team member based on active rules.
 */
export async function resolveAutoAssigneeForLead(params: {
  dealershipId: string;
  rawSource: string;
  vehicleId?: string;
}): Promise<{
  assignedUserId: string;
  assigneeName: string;
  assigneeEmail?: string;
  ruleName: string;
} | null> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return null;

  try {
    const [{ data: ruleRows }, members] = await Promise.all([
      admin
        .from("lead_assignment_rules")
        .select("*")
        .eq("dealership_id", params.dealershipId)
        .eq("is_active", true)
        .order("priority", { ascending: true })
        .order("created_at", { ascending: true }),
      fetchTenantTeamMembers(params.dealershipId),
    ]);

    const eligibleStaff = members.filter(
      (m) =>
        m.status === "active" &&
        ["sales", "manager", "admin", "owner"].includes(m.role) &&
        UUID_REGEX.test(m.id)
    );

    // Zero-config Solo Dealer mode: if dealership has only 1 active user and no rules, auto-assign to owner
    if (!ruleRows || ruleRows.length === 0) {
      if (eligibleStaff.length === 1) {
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

    const resolution = evaluateLeadAssignmentRules({
      rules,
      context: {
        source: normalizeLeadSourceKey(params.rawSource),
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
    const staffMember = members.find((m) => m.id === resolution.assignedUserId);
    const assigneeName =
      staffMember?.name || matchedRule?.assigneeName || "Assigned Team Member";

    return {
      assignedUserId: resolution.assignedUserId,
      assigneeName,
      assigneeEmail: staffMember?.email || undefined,
      ruleName: resolution.ruleName,
    };
  } catch {
    return null;
  }
}
