import { NextResponse } from "next/server";
import { getAuthenticatedTenantContext } from "@/lib/auth/tenant-context";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAuthenticatedTenantContext();
  let newLeadsCount = 0;

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { count } = await admin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("dealership_id", ctx.dealershipId)
      .eq("stage", "new");

    if (typeof count === "number") {
      newLeadsCount = count;
    }
  }

  return NextResponse.json(
    { newLeadsCount },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, private",
      },
    }
  );
}
