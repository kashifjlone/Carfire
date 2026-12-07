import { describe, expect, it } from "vitest";
import { isPlatformAdminEmail, parseSupportViewCookie } from "@/lib/super-admin/auth";
import { evaluateTenantRbac } from "@/lib/auth/rbac";

describe("Super Admin Console & Read-Only Support View-As (ADR-40)", () => {
  it("validates platform admin email allowlist case-insensitively", () => {
    const allowlist = "founder@carfire.com.au, ops@carfire.co.uk";
    expect(isPlatformAdminEmail("Founder@Carfire.com.au", allowlist)).toBe(true);
    expect(isPlatformAdminEmail("ops@carfire.co.uk", allowlist)).toBe(true);
    expect(isPlatformAdminEmail("dealer@random.com.au", allowlist)).toBe(false);
    expect(isPlatformAdminEmail("founder@carfire.com.au", "")).toBe(false);
  });

  it("rejects expired or malformed support view-as cookies", () => {
    const now = 1_700_000_000_000;
    const valid = parseSupportViewCookie(
      JSON.stringify({
        dealershipId: "11111111-1111-1111-1111-111111111111",
        dealershipName: "Peninsula Motor Group",
        expiresAt: now + 60_000,
      }),
      now
    );
    expect(valid?.dealershipId).toBe("11111111-1111-1111-1111-111111111111");

    const expired = parseSupportViewCookie(
      JSON.stringify({
        dealershipId: "11111111-1111-1111-1111-111111111111",
        dealershipName: "Peninsula Motor Group",
        expiresAt: now - 1,
      }),
      now
    );
    expect(expired).toBeNull();
    expect(parseSupportViewCookie("not-json", now)).toBeNull();
  });

  it("blocks all tenant mutations when Read-Only Support View is active", () => {
    const res = evaluateTenantRbac({
      context: {
        userId: "super-admin-support-view",
        dealershipId: "11111111-1111-1111-1111-111111111111",
        branchId: "22222222-2222-2222-2222-222222222222",
        dealershipName: "Peninsula Motor Group",
        role: "owner",
        isAuthenticated: true,
        isSupportView: true,
        source: "supabase",
      },
      allowedRoles: ["owner", "admin"],
    });
    expect(res.authorized).toBe(false);
    expect(res.error).toContain("Read-only Support View");
  });
});
