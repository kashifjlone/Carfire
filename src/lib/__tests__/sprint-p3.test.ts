import { describe, expect, it } from "vitest";
import { evaluateTenantRbac } from "@/lib/auth/rbac";
import sitemap from "@/app/sitemap";

describe("Sprint P3: RBAC DAL Guards & Dynamic Sitemap", () => {
  const authedSalesCtx = {
    userId: "user-sales-1",
    dealershipId: "11111111-1111-1111-1111-111111111111",
    branchId: "22222222-2222-2222-2222-222222222222",
    dealershipName: "Peninsula Motor Group",
    role: "sales" as const,
    isAuthenticated: true,
    source: "supabase" as const,
  };

  it("blocks sales role from owner/admin actions and rejects cross-tenant dealershipId", () => {
    const forbiddenRole = evaluateTenantRbac({
      context: authedSalesCtx,
      allowedRoles: ["owner", "admin"],
    });
    expect(forbiddenRole.authorized).toBe(false);
    expect(forbiddenRole.error).toContain("Forbidden");

    const crossTenant = evaluateTenantRbac({
      context: authedSalesCtx,
      allowedRoles: ["owner", "admin", "manager", "sales"],
      requestedDealershipId: "99999999-9999-9999-9999-999999999999",
    });
    expect(crossTenant.authorized).toBe(false);
    expect(crossTenant.error).toContain("Cross-tenant");

    const allowed = evaluateTenantRbac({
      context: authedSalesCtx,
      allowedRoles: ["owner", "admin", "manager", "sales"],
      requestedDealershipId: authedSalesCtx.dealershipId,
    });
    expect(allowed.authorized).toBe(true);
  });

  it("generates dynamic SEO sitemap including /storefront, /privacy, and published vehicles only", async () => {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls.some((u) => u.endsWith("/storefront"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/privacy"))).toBe(true);
    expect(urls.some((u) => u.includes("/vehicles/2021-toyota-rav4-gxl-s1042"))).toBe(true);
    expect(urls.some((u) => u.includes("2019-ford-ranger-s1044"))).toBe(false); // Draft excluded
  });
});
