import React from "react";
import { getDealershipDomainsAction } from "@/lib/domains/actions";
import { DomainManager } from "@/components/admin/DomainManager";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";

export const dynamic = "force-dynamic";

export default async function AdminDomainsPage() {
  const ctx = await getAuthenticatedTenantContext();
  const dealershipId = ctx.dealershipId;
  const initialDomains = await getDealershipDomainsAction(dealershipId);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Custom Domains & Edge Routing</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage your dealership&apos;s primary custom domain, DNS verification tokens, and automatic SSL certificates.
        </p>
      </div>

      <DomainManager
        initialDomains={initialDomains}
        dealershipId={dealershipId}
      />
    </div>
  );
}
