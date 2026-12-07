import React from "react";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { AuditLogViewer, type AuditLogRow } from "@/components/admin/AuditLogViewer";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const ctx = await getAuthenticatedTenantContext();
  let logs: AuditLogRow[] = [];

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data } = await admin
      .from("audit_logs")
      .select("id, action, resource_type, resource_id, actor_id, metadata, created_at")
      .eq("dealership_id", ctx.dealershipId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (Array.isArray(data)) {
      logs = data.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        action: String(r.action),
        resourceType: String(r.resource_type),
        resourceId: r.resource_id ? String(r.resource_id) : null,
        actorId: r.actor_id ? String(r.actor_id) : null,
        metadata: (r.metadata && typeof r.metadata === "object" ? r.metadata : {}) as Record<string, unknown>,
        createdAt: String(r.created_at),
      }));
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Security &amp; Audit Logs</h1>
        <p className="text-sm text-slate-500 mt-1">
          Append-only tenant audit trail tracking branding changes, subscription updates, and audited support views.
        </p>
      </div>

      <AuditLogViewer logs={logs} />
    </div>
  );
}
