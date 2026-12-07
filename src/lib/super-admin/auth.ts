import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const SUPPORT_VIEW_COOKIE = "carfire_support_view_as";

export interface SupportViewPayload {
  dealershipId: string;
  dealershipName: string;
  expiresAt: number;
}

export function isPlatformAdminEmail(email?: string | null, allowlistRaw?: string): boolean {
  if (!email) return false;
  const raw = allowlistRaw ?? process.env.PLATFORM_ADMIN_EMAILS ?? "";
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (list.length === 0) return false;
  return list.includes(email.trim().toLowerCase());
}

export function parseSupportViewCookie(raw?: string | null, nowMs = Date.now()): SupportViewPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SupportViewPayload>;
    if (
      typeof parsed.dealershipId === "string" &&
      parsed.dealershipId.length > 0 &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > nowMs
    ) {
      return {
        dealershipId: parsed.dealershipId,
        dealershipName: String(parsed.dealershipName || "Dealership"),
        expiresAt: parsed.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getActiveSupportView(): Promise<SupportViewPayload | null> {
  try {
    const cookieStore = await cookies();
    return parseSupportViewCookie(cookieStore.get(SUPPORT_VIEW_COOKIE)?.value);
  } catch {
    return null;
  }
}

export async function requirePlatformAdmin(): Promise<{
  authorized: boolean;
  email: string;
  userId: string | null;
  error?: string;
}> {
  const enforceAuth = process.env.ENFORCE_ADMIN_AUTH === "true";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

  if (!url || url.includes("mock-project")) {
    if (enforceAuth) {
      return { authorized: false, email: "", userId: null, error: "Supabase Auth is not configured." };
    }
    return { authorized: true, email: "platform-owner@carfire.com.au", userId: null };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (!enforceAuth) {
        return { authorized: true, email: "platform-owner@carfire.com.au", userId: null };
      }
      return { authorized: false, email: "", userId: null, error: "Authentication required." };
    }

    const allowlist = process.env.PLATFORM_ADMIN_EMAILS || "";
    if (enforceAuth || allowlist.trim().length > 0) {
      if (!isPlatformAdminEmail(user.email, allowlist)) {
        return {
          authorized: false,
          email: user.email || "",
          userId: user.id,
          error: "Forbidden: Platform Super-Admin privileges required.",
        };
      }
    }

    return { authorized: true, email: user.email || "", userId: user.id };
  } catch {
    if (!enforceAuth) {
      return { authorized: true, email: "platform-owner@carfire.com.au", userId: null };
    }
    return { authorized: false, email: "", userId: null, error: "Failed to verify platform admin session." };
  }
}
