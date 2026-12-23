import { cookies } from "next/headers";
import { getVerifiedSupabaseUser, requestCache } from "@/lib/perf/request-cache";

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

export function parseSupportViewCookie(
  raw?: string | null,
  nowMs = Date.now()
): SupportViewPayload | null {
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

/**
 * Verifies Platform Super-Admin privileges.
 * When real Supabase Auth is configured, ALWAYS requires an authenticated session
 * whose email appears in PLATFORM_ADMIN_EMAILS.
 */
const resolvePlatformAdmin = requestCache(async (): Promise<{
  authorized: boolean;
  email: string;
  userId: string | null;
  error?: string;
}> => {
  const enforceAuth = process.env.ENFORCE_ADMIN_AUTH === "true";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isRealSupabase = Boolean(url && !url.includes("mock-project"));

  if (!isRealSupabase) {
    if (enforceAuth) {
      return {
        authorized: false,
        email: "",
        userId: null,
        error: "Supabase Auth is not configured.",
      };
    }
    return { authorized: true, email: "platform-owner@carfire.com.au", userId: null };
  }

  try {
    const user = await getVerifiedSupabaseUser();

    if (!user) {
      return {
        authorized: false,
        email: "",
        userId: null,
        error: "Please sign in with your Platform Super-Admin account.",
      };
    }

    const allowlist = process.env.PLATFORM_ADMIN_EMAILS || "";
    if (!allowlist.trim()) {
      return {
        authorized: false,
        email: user.email || "",
        userId: user.id,
        error:
          "PLATFORM_ADMIN_EMAILS is not configured in server environment variables. Add your super-admin email to Vercel/env to unlock the Super-Admin Console.",
      };
    }

    if (!isPlatformAdminEmail(user.email, allowlist)) {
      return {
        authorized: false,
        email: user.email || "",
        userId: user.id,
        error: "Forbidden: Platform Super-Admin privileges required.",
      };
    }

    return { authorized: true, email: user.email || "", userId: user.id };
  } catch {
    return {
      authorized: false,
      email: "",
      userId: null,
      error: "Failed to verify platform admin session.",
    };
  }
});

export async function requirePlatformAdmin(): Promise<{
  authorized: boolean;
  email: string;
  userId: string | null;
  error?: string;
}> {
  return resolvePlatformAdmin();
}
