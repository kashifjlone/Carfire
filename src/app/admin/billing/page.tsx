import React from "react";
import { SAAS_PLANS } from "@/lib/billing/stripe";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { fetchTenantVehicles } from "@/lib/supabase/queries";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { BillingClient } from "@/components/admin/BillingClient";

export const dynamic = "force-dynamic";

export default async function AdminBillingPage() {
  const ctx = await getAuthenticatedTenantContext();
  const { vehicles } = await fetchTenantVehicles(ctx.dealershipId);
  const currentPlan = SAAS_PLANS[0];
  const currentVehicleCount = vehicles.filter((v) => v.publication_status === "published").length;

  let subscriptionStatus = "trialing";
  let dealershipAbn = "12 345 678 901";

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: dealer } = await admin
      .from("dealerships")
      .select("subscription_status, abn")
      .eq("id", ctx.dealershipId)
      .maybeSingle();

    if (dealer?.subscription_status) {
      subscriptionStatus = dealer.subscription_status;
    }
    if (dealer?.abn) {
      dealershipAbn = dealer.abn;
    }
  }

  const sampleInvoices = [
    {
      id: "INV-2026-003",
      date: "1 Nov 2026",
      amountAudExGst: 199.0,
      gstAud: 19.9,
      totalAud: 218.9,
      status: "Paid",
    },
    {
      id: "INV-2026-002",
      date: "1 Oct 2026",
      amountAudExGst: 199.0,
      gstAud: 19.9,
      totalAud: 218.9,
      status: "Paid",
    },
    {
      id: "INV-2026-001",
      date: "1 Sep 2026",
      amountAudExGst: 199.0,
      gstAud: 19.9,
      totalAud: 218.9,
      status: "Paid",
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Subscription &amp; Australian Tax Invoices</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage your dealership SaaS subscription, card details, and download compliant 10% GST Tax Invoices.
        </p>
      </div>

      <BillingClient
        plans={SAAS_PLANS}
        currentPlan={currentPlan}
        subscriptionStatus={subscriptionStatus}
        dealershipAbn={dealershipAbn}
        currentVehicleCount={currentVehicleCount}
        invoices={sampleInvoices}
      />
    </div>
  );
}
