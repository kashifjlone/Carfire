import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { getStorefrontBrandingAction } from "@/lib/branding/actions";
import { WindowCardHubClient } from "@/components/admin/WindowCardHubClient";

export const dynamic = "force-dynamic";

export default async function AdminWindowCardsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const [{ vehicles }, branding] = await Promise.all([
    fetchTenantVehicles(ctx.dealershipId),
    getStorefrontBrandingAction(ctx.dealershipId),
  ]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Print Windscreen Window Cards</h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate and print ACL-compliant QR windscreen window cards for your yard vehicles.
          Buyers scan the QR code to view the live Digital Vehicle Passport.
        </p>
      </div>

      <WindowCardHubClient
        vehicles={vehicles}
        branding={branding}
        dealershipName={ctx.dealershipName}
      />
    </div>
  );
}
