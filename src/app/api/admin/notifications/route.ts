import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export interface NotificationLeadItem {
  id: string;
  buyerName: string;
  buyerPhone: string;
  vehicleTitle: string;
  createdAt: string;
  assignedUserId: string | null;
}

export interface NotificationTaskItem {
  id: string;
  leadId: string;
  title: string;
  dueDate: string;
  isOverdue: boolean;
}

export async function GET() {
  const ctx = await getAuthenticatedTenantContext();
  if (!ctx.isAuthenticated || !ctx.dealershipId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") {
    return NextResponse.json({
      unreadCount: 0,
      newLeads: [],
      dueTasks: [],
      serverTime: new Date().toISOString(),
    });
  }

  const now = new Date();
  const upcomingCutoff = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();

  const [{ data: leadRows }, { data: taskRows }] = await Promise.all([
    admin
      .from("leads")
      .select(
        "id, created_at, assigned_user_id, customers(name, phone), vehicles(year, make, model, variant)"
      )
      .eq("dealership_id", ctx.dealershipId)
      .eq("stage", "new")
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("lead_tasks")
      .select("id, lead_id, title, due_date")
      .eq("dealership_id", ctx.dealershipId)
      .eq("is_completed", false)
      .lte("due_date", upcomingCutoff)
      .order("due_date", { ascending: true })
      .limit(10),
  ]);

  const newLeads: NotificationLeadItem[] = (leadRows || []).map((row) => {
    const cust = (Array.isArray(row.customers) ? row.customers[0] : row.customers) as
      | { name?: string; phone?: string }
      | null
      | undefined;
    const veh = (Array.isArray(row.vehicles) ? row.vehicles[0] : row.vehicles) as
      | { year?: number; make?: string; model?: string; variant?: string }
      | null
      | undefined;

    const vehicleTitle = veh
      ? `${veh.year || ""} ${veh.make || ""} ${veh.model || ""} ${veh.variant || ""}`.trim()
      : "General Enquiry";

    return {
      id: String(row.id),
      buyerName: cust?.name || "New Buyer",
      buyerPhone: cust?.phone || "",
      vehicleTitle,
      createdAt: String(row.created_at),
      assignedUserId: row.assigned_user_id ? String(row.assigned_user_id) : null,
    };
  });

  const dueTasks: NotificationTaskItem[] = (taskRows || []).map((row) => {
    const dueDate = String(row.due_date);
    return {
      id: String(row.id),
      leadId: String(row.lead_id),
      title: String(row.title),
      dueDate,
      isOverdue: new Date(dueDate).getTime() < now.getTime(),
    };
  });

  return NextResponse.json({
    unreadCount: newLeads.length + dueTasks.length,
    newLeads,
    dueTasks,
    serverTime: now.toISOString(),
  });
}
