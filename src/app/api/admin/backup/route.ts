import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { requireTenantRole } from "@/lib/auth/rbac";
import {
  fetchTenantVehicles,
  fetchTenantLeads,
  fetchTenantAccountingSales,
  fetchTenantTeamMembers,
} from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAuthenticatedTenantContext();
  const rbac = await requireTenantRole(["owner", "admin"], ctx.dealershipId);
  if (!rbac.authorized) {
    return NextResponse.json({ error: rbac.error || "Forbidden" }, { status: 403 });
  }

  const [
    { vehicles },
    { leads },
    sales,
    teamMembers,
    branding,
  ] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    fetchTenantLeads(ctx.dealershipId),
    fetchTenantAccountingSales(ctx.dealershipId),
    fetchTenantTeamMembers(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    dealershipId: ctx.dealershipId,
    dealershipName: ctx.dealershipName,
    counts: {
      vehicles: vehicles.length,
      leads: leads.length,
      sales: sales.length,
      staff: teamMembers.length,
    },
    branding,
    vehicles,
    leads,
    sales,
    staff: teamMembers,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="carfire-backup-${ctx.dealershipId.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
