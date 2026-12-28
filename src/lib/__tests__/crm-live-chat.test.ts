import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  mapActivitiesToPublicLiveChat,
  signLiveChatToken,
  verifyLiveChatToken,
} from "@/lib/crm/live-chat";
import { mapActivitiesToUnifiedTimeline } from "@/lib/crm/omnichannel";
import type { LeadActivityEntry } from "@/lib/crm/actions";

vi.mock("@/lib/auth/rbac", () => ({
  requireTenantRole: vi.fn(),
}));

import { requireTenantRole } from "@/lib/auth/rbac";
import { sendLeadLiveChatReplyAction } from "@/lib/crm/omnichannel-actions";

const mockRequireTenantRole = vi.mocked(requireTenantRole);

describe("Storefront Live Chat Token Security & Public Projection", () => {
  it("signs and verifies a live-chat session token and rejects tampered or expired tokens", () => {
    const token = signLiveChatToken(
      {
        dealershipId: "11111111-1111-1111-1111-111111111111",
        leadId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        buyerName: "Ali Khan",
      },
      3600
    );

    const verified = verifyLiveChatToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.dealershipId).toBe("11111111-1111-1111-1111-111111111111");
    expect(verified?.leadId).toBe("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
    expect(verified?.buyerName).toBe("Ali Khan");

    // Tampered signature must fail
    const [payloadPart, sigPart] = token.split(".");
    const tamperedSig = `${payloadPart}.${sigPart.slice(0, -2)}xx`;
    expect(verifyLiveChatToken(tamperedSig)).toBeNull();

    // Tampered payload must fail
    const forgedPayload = Buffer.from(
      JSON.stringify({
        dealershipId: "99999999-9999-9999-9999-999999999999",
        leadId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        buyerName: "Attacker",
        exp: Date.now() + 60_000,
      })
    ).toString("base64url");
    expect(verifyLiveChatToken(`${forgedPayload}.${sigPart}`)).toBeNull();

    // Expired token must fail
    const expired = signLiveChatToken(
      {
        dealershipId: "11111111-1111-1111-1111-111111111111",
        leadId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        buyerName: "Ali Khan",
      },
      -10
    );
    expect(verifyLiveChatToken(expired)).toBeNull();
  });

  it("projects ONLY web_chat activities to public storefront buyers and never leaks internal notes or other channels", () => {
    const rows = [
      {
        id: "act-internal-cost",
        details: { note: "Internal: bought at auction for $18,000 — hold firm at $24k" },
        created_at: "2026-12-28T06:01:00.000Z",
      },
      {
        id: "act-sms",
        details: { channel: "sms", direction: "outbound", body: "Private SMS" },
        created_at: "2026-12-28T06:02:00.000Z",
      },
      {
        id: "act-buyer-1",
        details: {
          channel: "web_chat",
          direction: "inbound",
          senderName: "Ali Khan",
          body: "Hi, is the 2026 Toyota RAV4 still available?",
        },
        created_at: "2026-12-28T06:00:00.000Z",
      },
      {
        id: "act-staff-1",
        details: {
          channel: "web_chat",
          direction: "outbound",
          senderName: "Sarah (Sales)",
          body: "Yes Ali! It is parked at our Main Showroom — want to book a test drive?",
        },
        created_at: "2026-12-28T06:03:00.000Z",
      },
    ];

    const publicBubbles = mapActivitiesToPublicLiveChat(rows, "Southern Auto Group");
    expect(publicBubbles).toHaveLength(2);
    expect(publicBubbles[0]).toMatchObject({
      direction: "inbound",
      senderName: "Ali Khan",
      body: "Hi, is the 2026 Toyota RAV4 still available?",
    });
    expect(publicBubbles[1]).toMatchObject({
      direction: "outbound",
      senderName: "Sarah (Sales)",
      body: "Yes Ali! It is parked at our Main Showroom — want to book a test drive?",
    });
  });

  it("maps web_chat messages into the CRM Unified Omnichannel Timeline", () => {
    const activities: LeadActivityEntry[] = [
      {
        id: "wc-1",
        activityType: "note",
        details: {
          channel: "web_chat",
          direction: "inbound",
          senderName: "Ali Khan",
          body: "Can I come at 3pm today?",
        },
        createdAt: "2026-12-28T06:10:00.000Z",
      },
      {
        id: "wc-2",
        activityType: "note",
        details: {
          channel: "web_chat",
          direction: "outbound",
          senderName: "Sales Team",
          body: "3pm is confirmed! Ask for Sarah at reception.",
        },
        createdAt: "2026-12-28T06:11:00.000Z",
      },
    ];

    const unified = mapActivitiesToUnifiedTimeline(activities);
    expect(unified).toHaveLength(2);
    expect(unified[0]).toMatchObject({
      channel: "web_chat",
      direction: "inbound",
      senderName: "Ali Khan",
    });
    expect(unified[1]).toMatchObject({
      channel: "web_chat",
      direction: "outbound",
      senderName: "Sales Team",
    });
  });
});

describe("sendLeadLiveChatReplyAction (CRM Staff Reply)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireTenantRole.mockResolvedValue({
      authorized: true,
      context: {
        userId: "staff-1",
        userName: "Sarah Connor",
        dealershipId: "11111111-1111-1111-1111-111111111111",
        dealershipName: "Southern Auto Group",
        role: "sales",
      },
    } as never);
  });

  it("blocks unauthorized users from replying to live chats", async () => {
    mockRequireTenantRole.mockResolvedValueOnce({
      authorized: false,
      error: "Unauthorized",
    } as never);

    const res = await sendLeadLiveChatReplyAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      body: "Hello!",
    });

    expect(res.success).toBe(false);
    expect(res.error).toBe("Unauthorized");
  });

  it("sends outbound web_chat reply with authenticated staff name", async () => {
    const res = await sendLeadLiveChatReplyAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      body: "Yes, the car is ready for inspection today!",
    });

    expect(res.success).toBe(true);
    expect(res.message?.channel).toBe("web_chat");
    expect(res.message?.direction).toBe("outbound");
    expect(res.message?.senderName).toBe("Sarah Connor");
    expect(res.activity?.details.channel).toBe("web_chat");
  });
});
