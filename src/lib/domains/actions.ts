"use server";

import { revalidatePath } from "next/cache";
import dns from "node:dns/promises";
import { customDomainSchema } from "@/lib/validations/domain";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireTenantRole } from "@/lib/auth/rbac";
import type { DealershipDomain } from "@/lib/types/domain";

let DEMO_DOMAINS: DealershipDomain[] = [
  {
    id: "dom-sydney-01",
    dealership_id: "11111111-1111-1111-1111-111111111111",
    hostname: "carfire-australia.vercel.app",
    status: "active",
    is_primary: true,
    verification_token: "yf_verify_sys_default_primary",
    ssl_status: "provisioned",
    apex_redirect: "none",
    verified_at: "2026-11-20T00:00:00Z",
    created_at: "2026-11-20T00:00:00Z",
  },
];

function revalidateDomains() {
  try {
    revalidatePath("/admin/domains");
  } catch {
    // Non-blocking outside request context
  }
}

export async function getDealershipDomainsAction(dealershipId: string): Promise<DealershipDomain[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data, error } = await admin
      .from("dealership_domains")
      .select("*")
      .eq("dealership_id", dealershipId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true });

    if (!error && Array.isArray(data)) {
      return data as DealershipDomain[];
    }
  }

  return DEMO_DOMAINS.filter((d) => d.dealership_id === dealershipId);
}

export async function addCustomDomainAction(params: {
  dealershipId: string;
  hostname: string;
}): Promise<{ success: boolean; domain?: DealershipDomain; error?: string }> {
  const parsed = customDomainSchema.safeParse(params);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid domain name" };
  }

  const { dealershipId, hostname } = parsed.data;
  const rbac = await requireTenantRole(["owner", "admin"], dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: existing } = await admin
      .from("dealership_domains")
      .select("id")
      .eq("hostname", hostname)
      .maybeSingle();

    if (existing) {
      return { success: false, error: "This domain is already registered to a dealership lot" };
    }

    const { data: inserted, error } = await admin
      .from("dealership_domains")
      .insert({
        dealership_id: dealershipId,
        hostname,
        status: "pending_dns",
        is_primary: false,
        ssl_status: "pending",
        apex_redirect: hostname.startsWith("www.") ? "to_apex" : "none",
      })
      .select("*")
      .single();

    if (error || !inserted) {
      return { success: false, error: error?.message || "Failed to register custom domain" };
    }

    revalidateDomains();
    return { success: true, domain: inserted as DealershipDomain };
  }

  const existing = DEMO_DOMAINS.find((d) => d.hostname === hostname);
  if (existing) {
    return { success: false, error: "This domain is already registered to a dealership lot" };
  }

  const newDomain: DealershipDomain = {
    id: `dom-${Date.now()}`,
    dealership_id: dealershipId,
    hostname,
    status: "pending_dns",
    is_primary: false,
    verification_token: `yf_verify_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`,
    ssl_status: "pending",
    apex_redirect: hostname.startsWith("www.") ? "to_apex" : "none",
    verified_at: null,
    created_at: new Date().toISOString(),
  };

  DEMO_DOMAINS.push(newDomain);
  return { success: true, domain: newDomain };
}

async function checkLiveDnsVerification(hostname: string, token: string): Promise<boolean> {
  try {
    const txtRecords = await dns.resolveTxt(`_carfire-verify.${hostname}`);
    const flattened = txtRecords.flat().join(" ");
    if (flattened.includes(token)) {
      return true;
    }
  } catch {
    // Check CNAME / A fallback if TXT isn't propagated yet
  }

  try {
    const cnames = await dns.resolveCname(hostname);
    if (cnames.some((c) => c.includes("vercel") || c.includes("carfire"))) {
      return true;
    }
  } catch {
    // Not a CNAME record
  }

  return false;
}

export async function verifyDomainDnsAction(params: {
  dealershipId: string;
  domainId: string;
}): Promise<{ success: boolean; status?: DealershipDomain["status"]; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: domain, error: fetchError } = await admin
      .from("dealership_domains")
      .select("*")
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId)
      .maybeSingle();

    if (fetchError || !domain) {
      return { success: false, error: "Domain not found" };
    }

    const dnsOk = await checkLiveDnsVerification(domain.hostname, domain.verification_token);
    if (!dnsOk) {
      return {
        success: false,
        error: `DNS record not detected yet for ${domain.hostname}. Add TXT _carfire-verify.${domain.hostname} = ${domain.verification_token} or point CNAME to cname.vercel-dns.com and retry.`,
      };
    }

    const { error: updateError } = await admin
      .from("dealership_domains")
      .update({
        status: "active",
        ssl_status: "provisioned",
        verified_at: new Date().toISOString(),
      })
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    revalidateDomains();
    return { success: true, status: "active" };
  }

  const domain = DEMO_DOMAINS.find((d) => d.id === params.domainId && d.dealership_id === params.dealershipId);
  if (!domain) {
    return { success: false, error: "Domain not found" };
  }

  domain.status = "active";
  domain.ssl_status = "provisioned";
  domain.verified_at = new Date().toISOString();

  return { success: true, status: "active" };
}

export async function setPrimaryDomainAction(params: {
  dealershipId: string;
  domainId: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: target } = await admin
      .from("dealership_domains")
      .select("id, status")
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId)
      .maybeSingle();

    if (!target) {
      return { success: false, error: "Target domain not found" };
    }
    if (target.status !== "active") {
      return { success: false, error: "Domain must be active and verified before setting as primary" };
    }

    await admin
      .from("dealership_domains")
      .update({ is_primary: false })
      .eq("dealership_id", params.dealershipId);

    const { error: setErr } = await admin
      .from("dealership_domains")
      .update({ is_primary: true })
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId);

    if (setErr) {
      return { success: false, error: setErr.message };
    }

    revalidateDomains();
    return { success: true };
  }

  const target = DEMO_DOMAINS.find((d) => d.id === params.domainId && d.dealership_id === params.dealershipId);
  if (!target) {
    return { success: false, error: "Target domain not found" };
  }
  if (target.status !== "active") {
    return { success: false, error: "Domain must be active and verified before setting as primary" };
  }

  DEMO_DOMAINS = DEMO_DOMAINS.map((d) =>
    d.dealership_id === params.dealershipId ? { ...d, is_primary: d.id === params.domainId } : d
  );

  return { success: true };
}

export async function deleteCustomDomainAction(params: {
  dealershipId: string;
  domainId: string;
}): Promise<{ success: boolean; error?: string }> {
  const rbac = await requireTenantRole(["owner", "admin"], params.dealershipId);
  if (!rbac.authorized) {
    return { success: false, error: rbac.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const { data: target } = await admin
      .from("dealership_domains")
      .select("id, is_primary")
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId)
      .maybeSingle();

    if (!target) {
      return { success: false, error: "Domain not found" };
    }
    if (target.is_primary) {
      return {
        success: false,
        error: "Cannot delete the primary storefront domain. Please set another primary domain first.",
      };
    }

    const { error } = await admin
      .from("dealership_domains")
      .delete()
      .eq("id", params.domainId)
      .eq("dealership_id", params.dealershipId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidateDomains();
    return { success: true };
  }

  const target = DEMO_DOMAINS.find((d) => d.id === params.domainId && d.dealership_id === params.dealershipId);
  if (!target) {
    return { success: false, error: "Domain not found" };
  }

  if (target.is_primary) {
    return {
      success: false,
      error: "Cannot delete the primary storefront domain. Please set another primary domain first.",
    };
  }

  DEMO_DOMAINS = DEMO_DOMAINS.filter((d) => d.id !== params.domainId);
  return { success: true };
}
