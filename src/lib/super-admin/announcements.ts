"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export interface PlatformAnnouncement {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning";
  active: boolean;
  createdAt: string;
  createdBy: string;
}

const globalForAnnouncements = globalThis as unknown as {
  platformAnnouncements?: PlatformAnnouncement[];
  activeAnnouncementCache?: { value: PlatformAnnouncement | null; expiresAt: number };
};

const ANNOUNCEMENT_CACHE_TTL_MS = 30_000;

function invalidateAnnouncementCache() {
  globalForAnnouncements.activeAnnouncementCache = undefined;
}

function getStore(): PlatformAnnouncement[] {
  if (!globalForAnnouncements.platformAnnouncements) {
    globalForAnnouncements.platformAnnouncements = [];
  }
  return globalForAnnouncements.platformAnnouncements;
}

function mapRow(row: Record<string, unknown>): PlatformAnnouncement {
  return {
    id: String(row.id),
    title: String(row.title),
    message: String(row.message),
    severity: row.severity === "warning" ? "warning" : "info",
    active: Boolean(row.active),
    createdAt: String(row.created_at),
    createdBy: String(row.created_by || ""),
  };
}

export async function listPlatformAnnouncementsAction(): Promise<PlatformAnnouncement[]> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      const { data, error } = await admin
        .from("platform_announcements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      if (!error && data) {
        return data.map((r) => mapRow(r as Record<string, unknown>));
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return [...getStore()];
}

export async function getActivePlatformAnnouncement(): Promise<PlatformAnnouncement | null> {
  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    const cached = globalForAnnouncements.activeAnnouncementCache;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    try {
      const { data, error } = await admin
        .from("platform_announcements")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!error) {
        const mapped = data ? mapRow(data as Record<string, unknown>) : null;
        globalForAnnouncements.activeAnnouncementCache = {
          value: mapped,
          expiresAt: Date.now() + ANNOUNCEMENT_CACHE_TTL_MS,
        };
        return mapped;
      }
    } catch {
      // Fallback to in-memory
    }
  }
  const active = getStore().find((a) => a.active);
  return active || null;
}

const CreateAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(80),
  message: z.string().trim().min(5).max(260),
  severity: z.enum(["info", "warning"]).default("info"),
});

export async function createPlatformAnnouncementAction(rawInput: unknown): Promise<{
  success: boolean;
  announcement?: PlatformAnnouncement;
  error?: string;
}> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const parsed = CreateAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid announcement payload",
    };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      await admin
        .from("platform_announcements")
        .update({ active: false })
        .eq("active", true);

      const { data, error } = await admin
        .from("platform_announcements")
        .insert({
          title: parsed.data.title,
          message: parsed.data.message,
          severity: parsed.data.severity,
          active: true,
          created_by: auth.email,
        })
        .select("*")
        .single();

      if (!error && data) {
        invalidateAnnouncementCache();
        try {
          revalidatePath("/admin");
          revalidatePath("/super-admin");
        } catch {
          // ignore
        }
        return { success: true, announcement: mapRow(data as Record<string, unknown>) };
      }
    } catch {
      // Fallback to in-memory
    }
  }

  const item: PlatformAnnouncement = {
    id: `ann-${Date.now()}`,
    title: parsed.data.title,
    message: parsed.data.message,
    severity: parsed.data.severity,
    active: true,
    createdAt: new Date().toISOString(),
    createdBy: auth.email,
  };

  const store = getStore();
  for (const existing of store) {
    existing.active = false;
  }
  store.unshift(item);

  try {
    revalidatePath("/admin");
    revalidatePath("/super-admin");
  } catch {
    // Non-blocking in tests
  }

  return { success: true, announcement: item };
}

export async function togglePlatformAnnouncementAction(
  id: string,
  active: boolean
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePlatformAdmin();
  if (!auth.authorized) {
    return { success: false, error: auth.error || "Forbidden" };
  }

  const admin = createServiceRoleClient();
  if (admin && process.env.NODE_ENV !== "test") {
    try {
      if (active) {
        await admin
          .from("platform_announcements")
          .update({ active: false })
          .eq("active", true);
      }
      const { error } = await admin
        .from("platform_announcements")
        .update({ active })
        .eq("id", id);

      if (!error) {
        invalidateAnnouncementCache();
        try {
          revalidatePath("/admin");
          revalidatePath("/super-admin");
        } catch {
          // ignore
        }
        return { success: true };
      }
    } catch {
      // Fallback to in-memory
    }
  }

  const store = getStore();
  const target = store.find((a) => a.id === id);
  if (!target) {
    return { success: false, error: "Announcement not found." };
  }

  if (active) {
    for (const existing of store) {
      existing.active = false;
    }
  }
  target.active = active;

  try {
    revalidatePath("/admin");
    revalidatePath("/super-admin");
  } catch {
    // Non-blocking in tests
  }

  return { success: true };
}
