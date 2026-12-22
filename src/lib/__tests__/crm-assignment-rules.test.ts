import { describe, expect, it } from "vitest";
import {
  evaluateLeadAssignmentRules,
  normalizeLeadSourceKey,
  type LeadAssignmentRule,
} from "@/lib/crm/assignment-rules";

const BASE_RULE: LeadAssignmentRule = {
  id: "rule-1",
  dealershipId: "11111111-1111-1111-1111-111111111111",
  name: "Base Rule",
  isActive: true,
  priority: 100,
  matchSource: null,
  matchVehicleCondition: null,
  matchBranchId: null,
  assignmentMode: "round_robin",
  assigneeUserId: null,
  assigneeName: null,
  roundRobinUserIds: [],
  lastAssignedIndex: -1,
  createdAt: "2026-12-22T00:00:00.000Z",
};

describe("CRM Automatic Lead Assignment Rules Engine", () => {
  it("routes higher-priority source-specific rules ahead of catch-all round-robin rules", () => {
    const rules: LeadAssignmentRule[] = [
      { ...BASE_RULE, id: "fallback", name: "All Leads Rotation", priority: 100 },
      {
        ...BASE_RULE,
        id: "offers",
        name: "Online Offers to Manager",
        priority: 10,
        matchSource: "online_offer",
        assignmentMode: "specific_user",
        assigneeUserId: "manager-uuid",
        assigneeName: "Sales Manager",
      },
    ];

    const res = evaluateLeadAssignmentRules({
      rules,
      context: { source: "online_offer", vehicleCondition: "used" },
      eligibleStaffIds: ["staff-a", "staff-b"],
    });

    expect(res).not.toBeNull();
    expect(res?.ruleId).toBe("offers");
    expect(res?.assignedUserId).toBe("manager-uuid");
  });

  it("rotates fairly in round-robin mode and wraps around back to the first team member", () => {
    const pool = ["staff-1", "staff-2", "staff-3"];

    const first = evaluateLeadAssignmentRules({
      rules: [{ ...BASE_RULE, lastAssignedIndex: -1 }],
      context: { source: "website_enquiry" },
      eligibleStaffIds: pool,
    });
    expect(first?.assignedUserId).toBe("staff-1");
    expect(first?.nextRoundRobinIndex).toBe(0);

    const second = evaluateLeadAssignmentRules({
      rules: [{ ...BASE_RULE, lastAssignedIndex: 0 }],
      context: { source: "website_enquiry" },
      eligibleStaffIds: pool,
    });
    expect(second?.assignedUserId).toBe("staff-2");
    expect(second?.nextRoundRobinIndex).toBe(1);

    const wrap = evaluateLeadAssignmentRules({
      rules: [{ ...BASE_RULE, lastAssignedIndex: 2 }],
      context: { source: "website_enquiry" },
      eligibleStaffIds: pool,
    });
    expect(wrap?.assignedUserId).toBe("staff-1");
    expect(wrap?.nextRoundRobinIndex).toBe(0);
  });

  it("skips paused/inactive rules and matches vehicle condition accurately", () => {
    const rules: LeadAssignmentRule[] = [
      {
        ...BASE_RULE,
        id: "paused",
        priority: 1,
        isActive: false,
        assignmentMode: "specific_user",
        assigneeUserId: "paused-staff",
      },
      {
        ...BASE_RULE,
        id: "new-cars",
        priority: 20,
        matchVehicleCondition: "new",
        assignmentMode: "specific_user",
        assigneeUserId: "new-car-specialist",
      },
    ];

    const usedMatch = evaluateLeadAssignmentRules({
      rules,
      context: { source: "website_enquiry", vehicleCondition: "used" },
      eligibleStaffIds: ["staff-1"],
    });
    expect(usedMatch).toBeNull();

    const newMatch = evaluateLeadAssignmentRules({
      rules,
      context: { source: "website_enquiry", vehicleCondition: "new" },
      eligibleStaffIds: ["staff-1"],
    });
    expect(newMatch?.assignedUserId).toBe("new-car-specialist");
  });

  it("normalizes human-readable source labels into canonical rule source keys", () => {
    expect(normalizeLeadSourceKey("Test Drive Booking")).toBe("test_drive_booking");
    expect(normalizeLeadSourceKey("Online Offer")).toBe("online_offer");
    expect(normalizeLeadSourceKey("Walk-In")).toBe("walk_in");
    expect(normalizeLeadSourceKey("Phone Call")).toBe("phone_call");
    expect(normalizeLeadSourceKey("Website Enquiry")).toBe("website_enquiry");
  });
});
