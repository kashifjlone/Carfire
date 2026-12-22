"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { isPlatformAdminEmail, SUPPORT_VIEW_COOKIE } from "@/lib/super-admin/auth";

const LoginSchema = z.object({
  email: z.string().email("Please enter a valid work email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  turnstileToken: z.string().optional().default(""),
  nextPath: z.string().optional().default(""),
});

export interface AuthActionResult {
  success: boolean;
  error?: string;
  redirectTo?: string;
  mode?: "supabase" | "demo";
}

function isSafeInternalPath(path?: string): boolean {
  if (!path) return false;
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/login");
}

export async function signInDealerAction(rawInput: unknown): Promise<AuthActionResult> {
  const parsed = LoginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid login credentials.",
    };
  }

  const { email, password, turnstileToken, nextPath } = parsed.data;
  const headerStore = await headers();
  const clientIp = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

  const turnstileResult = await verifyTurnstileToken({
    token: turnstileToken,
    remoteIp: clientIp,
  });
  if (!turnstileResult.success) {
    return {
      success: false,
      error: "Security verification failed. Please complete the Turnstile check and try again.",
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

  if (!supabaseUrl || supabaseUrl.includes("mock-project")) {
    return {
      success: false,
      error: "Supabase Auth is not configured in this environment. Use Demo Sign-In below.",
    };
  }

  const supabase = await createClient();
  const { data: signInData, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !signInData.user) {
    return {
      success: false,
      error: error?.message || "Invalid email or password.",
    };
  }

  const user = signInData.user;
  const isSuperAdmin = isPlatformAdminEmail(user.email);

  // Check dealership membership (and auto-activate if newly invited)
  const admin = createServiceRoleClient();
  let membershipRole: string | null = null;
  let hasMembership = false;

  if (admin) {
    const { data: memberships } = await admin
      .from("memberships")
      .select("dealership_id, role, status")
      .eq("user_id", user.id)
      .in("status", ["active", "invited"])
      .limit(5);

    const activeOrInvited =
      memberships?.find((m) => m.status === "active") || memberships?.[0] || null;

    if (activeOrInvited?.dealership_id) {
      hasMembership = true;
      membershipRole = String(activeOrInvited.role || "sales");
      if (activeOrInvited.status === "invited") {
        await admin
          .from("memberships")
          .update({ status: "active" })
          .eq("user_id", user.id)
          .eq("dealership_id", activeOrInvited.dealership_id);
      }
    }
  }

  if (!isSuperAdmin && !hasMembership) {
    await supabase.auth.signOut();
    return {
      success: false,
      error:
        "Your account is not assigned to an active dealership. Please ask your Dealership Owner to invite you from Team & Staff.",
    };
  }

  // Clear any leftover demo/support cookies on real login
  const cookieStore = await cookies();
  cookieStore.delete("carfire_demo_session");
  cookieStore.delete(SUPPORT_VIEW_COOKIE);

  // Smart role-based redirect
  let redirectTo = "/admin";
  if (isSafeInternalPath(nextPath)) {
    if (nextPath.startsWith("/super-admin") && isSuperAdmin) {
      redirectTo = nextPath;
    } else if (nextPath.startsWith("/admin") && hasMembership) {
      redirectTo = nextPath;
    } else if (isSuperAdmin && !hasMembership) {
      redirectTo = "/super-admin";
    }
  } else if (isSuperAdmin && !hasMembership) {
    redirectTo = "/super-admin";
  } else if (membershipRole === "sales") {
    redirectTo = "/admin/leads";
  } else if (hasMembership) {
    redirectTo = "/admin";
  } else if (isSuperAdmin) {
    redirectTo = "/super-admin";
  }

  return {
    success: true,
    redirectTo,
    mode: "supabase",
  };
}

export async function startDemoSessionAction(): Promise<AuthActionResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isRealSupabase = Boolean(supabaseUrl && !supabaseUrl.includes("mock-project"));
  const allowDemo =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true" || !isRealSupabase;

  if (!allowDemo) {
    return {
      success: false,
      error: "Demo sign-in is disabled in production. Please sign in with your email and password.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set("carfire_demo_session", "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });

  return {
    success: true,
    redirectTo: "/admin",
    mode: "demo",
  };
}

export async function signOutDealerAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete("carfire_demo_session");
  cookieStore.delete(SUPPORT_VIEW_COOKIE);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (supabaseUrl && !supabaseUrl.includes("mock-project")) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if no active Supabase session
    }
  }

  redirect("/login");
}
