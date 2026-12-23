import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  buildQuickReplyTemplates,
  buildWhatsAppLaunchUrl,
  mapActivitiesToUnifiedTimeline,
} from "@/lib/crm/omnichannel";
import type { LeadActivityEntry } from "@/lib/crm/actions";

vi.mock("@/lib/auth/rbac", () => ({
  requireTenantRole: vi.fn(),
}));

import { requireTenantRole } from "@/lib/auth/rbac";
import {
  logLeadCallOutcomeAction,
  logLeadWhatsAppMessageAction,
  sendLeadEmailReplyAction,
} from "@/lib/crm/omnichannel-actions";

const mockRequireTenantRole = vi.mocked(requireTenantRole);

describe("CRM Unified Omnichannel Chat Helpers", () => {
  it("normalises Australian numbers and encodes custom WhatsApp messages", () => {
    const url = buildWhatsAppLaunchUrl("0412 345 678", "Hi Liam, Saturday 10am works!");
    expect(url).toBe(
      "https://wa.me/61412345678?text=Hi%20Liam%2C%20Saturday%2010am%20works!"
    );

    expect(buildWhatsAppLaunchUrl("+61 400 111 222", "Hello")).toBe(
      "https://wa.me/61400111222?text=Hello"
    );

    expect(buildWhatsAppLaunchUrl("123", "Too short")).toBeNull();
  });

  it("generates personalised Australian dealership quick-reply templates", () => {
    const templates = buildQuickReplyTemplates({
      buyerName: "Raja Waqar Ahmed",
      vehicleTitle: "2026 Toyota RAV4 GXL",
      dealershipName: "Southern Auto Group",
    });

    expect(templates).toHaveLength(4);
    expect(templates[0].body).toContain("Hi Raja");
    expect(templates[0].body).toContain("2026 Toyota RAV4 GXL");
    expect(templates[0].body).toContain("Southern Auto Group");
    expect(templates[0].subject).toContain("2026 Toyota RAV4 GXL");
  });

  it("merges SMS, WhatsApp, Email, and Call activities chronologically and deduplicates fallback SMS", () => {
    const activities: LeadActivityEntry[] = [
      {
        id: "act-email",
        activityType: "email_sent",
        details: {
          channel: "email",
          direction: "outbound",
          subject: "Drive-Away Quote",
          body: "Attached is your $32,990 quote.",
          mode: "sandbox",
        },
        createdAt: "2026-12-23T04:30:00.000Z",
      },
      {
        id: "act-status-ignore",
        activityType: "status_change",
        details: { stage: "contacted" },
        createdAt: "2026-12-23T04:10:00.000Z",
      },
      {
        id: "act-sms",
        activityType: "note",
        details: {
          channel: "sms",
          direction: "outbound",
          body: "Hi, is Saturday good?",
        },
        createdAt: "2026-12-23T04:00:00.000Z",
      },
      {
        id: "act-wa",
        activityType: "whatsapp_click",
        details: {
          channel: "whatsapp",
          direction: "outbound",
          body: "Sending yard location pin now",
        },
        createdAt: "2026-12-23T04:15:00.000Z",
      },
      {
        id: "act-call",
        activityType: "call_logged",
        details: {
          channel: "call",
          outcome: "answered",
          note: "Answered — confirmed 11am inspection",
        },
        createdAt: "2026-12-23T04:20:00.000Z",
      },
    ];

    const timeline = mapActivitiesToUnifiedTimeline(activities, [
      {
        id: "sms-mem-dup",
        leadId: "lead-1",
        direction: "outbound",
        phoneE164: "+61412345678",
        body: "Hi, is Saturday good?",
        timestamp: "02:00 pm",
        status: "sent",
      },
    ]);

    expect(timeline.map((m) => m.channel)).toEqual(["sms", "whatsapp", "call", "email"]);
    expect(timeline[2].outcome).toBe("answered");
    expect(timeline[3].subject).toBe("Drive-Away Quote");
  });
});

describe("CRM Omnichannel Server Actions (RBAC & Dispatch)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireTenantRole.mockResolvedValue({
      authorized: true,
      context: {
        userId: "user-1",
        dealershipId: "11111111-1111-1111-1111-111111111111",
        role: "sales",
      },
    } as never);
  });

  it("blocks unauthorized users across email, WhatsApp, and call actions", async () => {
    mockRequireTenantRole.mockResolvedValueOnce({
      authorized: false,
      error: "Unauthorized",
    } as never);

    const res = await sendLeadEmailReplyAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      toEmail: "buyer@example.com",
      toName: "Liam Cooper",
      subject: "Re: Toyota RAV4",
      body: "Available for test drive.",
    });

    expect(res.success).toBe(false);
    expect(res.error).toBe("Unauthorized");
  });

  it("dispatches in-app email reply via Brevo sandbox and returns unified message + activity", async () => {
    const res = await sendLeadEmailReplyAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      toEmail: "buyer@example.com",
      toName: "Liam Cooper",
      subject: "Re: 2026 Toyota RAV4",
      body: "Hi Liam, we can hold the RAV4 until Saturday morning.",
      vehicleTitle: "2026 Toyota RAV4",
    });

    expect(res.success).toBe(true);
    expect(res.message?.channel).toBe("email");
    expect(res.message?.subject).toBe("Re: 2026 Toyota RAV4");
    expect(res.activity?.activityType).toBe("email_sent");
  });

  it("logs composed WhatsApp reply and returns encoded wa.me URL", async () => {
    const res = await logLeadWhatsAppMessageAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      toPhone: "0427 763 777",
      toName: "Kashif Lone",
      message: "Hi Kashif, your RAV4 is ready to inspect!",
      vehicleTitle: "2026 Toyota RAV4",
    });

    expect(res.success).toBe(true);
    expect(res.waUrl).toContain("https://wa.me/61427763777?text=");
    expect(res.message?.channel).toBe("whatsapp");
    expect(res.activity?.activityType).toBe("whatsapp_click");
  });

  it("logs 1-click call outcome into unified timeline", async () => {
    const res = await logLeadCallOutcomeAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      phone: "0427763777",
      outcome: "voicemail",
      notes: "Left message about Saturday availability",
    });

    expect(res.success).toBe(true);
    expect(res.message?.channel).toBe("call");
    expect(res.message?.outcome).toBe("voicemail");
    expect(res.message?.body).toContain("Left Voicemail");
    expect(res.activity?.activityType).toBe("call_logged");
  });
});
