"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/super-admin/auth";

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
};

function getStore(): PlatformAnnouncement[] {
  if (!globalForAnnouncements.platformAnnouncements) {
    globalForAnnouncements.platformAnnouncements = [];
  }
  return globalForAnnouncements.platformAnnouncements;
}

export async function listPlatformAnnouncementsAction(): Promise<PlatformAnnouncement[]> {
  return [...getStore()];
}

export async function getActivePlatformAnnouncement(): Promise<PlatformAnnouncement | null> {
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

  const item: PlatformAnnouncement = {
    id: `ann-${Date.now()}`,
    title: parsed.data.title,
    message: parsed.data.message,
    severity: parsed.data.severity,
    active: true,
    createdAt: new Date().toISOString(),
    createdBy: auth.email,
  };

  // Keep only the latest active announcement pinned by default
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
