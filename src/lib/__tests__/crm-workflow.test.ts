import { describe, expect, it } from "vitest";
import {
  getCrmTeamMode,
  getLeadSlaBadge,
  matchesOwnerFilter,
} from "@/lib/crm/workflow";

describe("CRM Solo vs Multi-Team Workflow Helpers", () => {
  it("enables zero-config Solo Mode when dealership has 1 or fewer staff members while letting owner configure teams", () => {
    const solo = getCrmTeamMode({ staffCount: 1, currentUserRole: "owner" });
    expect(solo.isTeamMode).toBe(false);
    expect(solo.canManageRules).toBe(true);
    expect(solo.defaultOwnerFilter).toBe("all");
  });

  it("enables Multi-Team Mode with role-appropriate defaults for sales vs manager", () => {
    const salesMode = getCrmTeamMode({ staffCount: 4, currentUserRole: "sales" });
    expect(salesMode.isTeamMode).toBe(true);
    expect(salesMode.canManageRules).toBe(false);
    expect(salesMode.defaultOwnerFilter).toBe("mine");

    const managerMode = getCrmTeamMode({ staffCount: 4, currentUserRole: "manager" });
    expect(managerMode.isTeamMode).toBe(true);
    expect(managerMode.canManageRules).toBe(true);
    expect(managerMode.defaultOwnerFilter).toBe("all");
  });

  it("computes speed-to-lead SLA badges accurately for untouched new leads", () => {
    const now = new Date("2026-12-22T12:00:00.000Z").getTime();

    const fresh = getLeadSlaBadge("new", "2026-12-22T11:45:00.000Z", now);
    expect(fresh.level).toBe("ok");
    expect(fresh.label).toBeUndefined();

    const warning = getLeadSlaBadge("new", "2026-12-22T11:15:00.000Z", now);
    expect(warning.level).toBe("warning");
    expect(warning.label).toBe("Waiting 45m");

    const critical = getLeadSlaBadge("new", "2026-12-22T09:00:00.000Z", now);
    expect(critical.level).toBe("critical");
    expect(critical.label).toBe("Waiting 3h+");

    const contacted = getLeadSlaBadge("contacted", "2026-12-20T09:00:00.000Z", now);
    expect(contacted.level).toBe("ok");
  });

  it("filters leads cleanly by All Team, My Leads, Unassigned, or specific Rep UUID", () => {
    expect(
      matchesOwnerFilter({
        assignedUserId: "rep-1",
        ownerFilter: "mine",
        currentUserId: "rep-1",
      })
    ).toBe(true);

    expect(
      matchesOwnerFilter({
        assignedUserId: "rep-2",
        ownerFilter: "mine",
        currentUserId: "rep-1",
      })
    ).toBe(false);

    expect(
      matchesOwnerFilter({
        assignedUserId: undefined,
        ownerFilter: "unassigned",
        currentUserId: "rep-1",
      })
    ).toBe(true);

    expect(
      matchesOwnerFilter({
        assignedUserId: "rep-2",
        ownerFilter: "rep-2",
        currentUserId: "manager-1",
      })
    ).toBe(true);
  });
});
