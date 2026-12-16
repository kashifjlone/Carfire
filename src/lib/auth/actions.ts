"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { verifyTurnstileToken } from "@/lib/security/turnstile";

const LoginSchema = z.object({
  email: z.string().email("Please enter a valid dealership email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  turnstileToken: z.string().optional().default(""),
});

export interface AuthActionResult {
  success: boolean;
  error?: string;
  redirectTo?: string;
  mode?: "supabase" | "demo";
}

export async function signInDealerAction(rawInput: unknown): Promise<AuthActionResult> {
  const parsed = LoginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid login credentials.",
    };
  }

  const { email, password, turnstileToken } = parsed.data;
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
      error: "Supabase Auth is not configured in this environment. Use 1-Click Demo Sign-In below.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: true,
    redirectTo: "/admin/inventory",
    mode: "supabase",
  };
}

export async function startDemoSessionAction(): Promise<AuthActionResult> {
  const cookieStore = await cookies();
  cookieStore.set("carfire_demo_session", "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });

  return {
    success: true,
    redirectTo: "/admin/inventory",
    mode: "demo",
  };
}

export async function signOutDealerAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete("carfire_demo_session");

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
