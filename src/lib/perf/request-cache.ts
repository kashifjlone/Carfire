import * as React from "react";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

type CacheWrapper = <T extends (...args: never[]) => unknown>(fn: T) => T;

const maybeReactCache = (React as unknown as { cache?: CacheWrapper }).cache;

/**
 * Request-scoped deduplication wrapper.
 * Uses React's server `cache()` in Next.js App Router, and safely passes through in test runners.
 */
export function requestCache<T extends (...args: never[]) => unknown>(fn: T): T {
  if (typeof maybeReactCache === "function" && process.env.NODE_ENV !== "test") {
    return maybeReactCache(fn);
  }
  return fn;
}

/**
 * Shared per-request Supabase Auth user lookup.
 * Prevents layout, page, RBAC, and super-admin checks from hitting `supabase.auth.getUser()` 4-5x per click.
 */
export const getVerifiedSupabaseUser = requestCache(async (): Promise<User | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (!url || url.includes("mock-project") || process.env.NODE_ENV === "test") {
    return null;
  }
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user || null;
  } catch {
    return null;
  }
});
