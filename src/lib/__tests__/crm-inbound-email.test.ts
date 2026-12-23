import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  buildDealershipInboundConfig,
  buildLeadReplyToAddress,
  extractCustomDomainCandidatesFromRecipients,
  extractDealershipSlugFromRecipients,
  extractLeadIdFromRecipients,
  parseInboundEmailWebhookPayload,
  stripEmailQuotedReply,
} from "@/lib/crm/inbound-email";
import { mapActivitiesToUnifiedTimeline } from "@/lib/crm/omnichannel";
import type { LeadActivityEntry } from "@/lib/crm/actions";

vi.mock("@/lib/auth/rbac", () => ({
  requireTenantRole: vi.fn(),
}));

import { requireTenantRole } from "@/lib/auth/rbac";
import { simulateInboundEmailReplyAction } from "@/lib/crm/omnichannel-actions";

const mockRequireTenantRole = vi.mocked(requireTenantRole);

describe("Inbound Client Email Parsing & Reply-To Routing", () => {
  const originalDomain = process.env.CRM_INBOUND_EMAIL_DOMAIN;
  const originalSender = process.env.BREVO_SENDER_EMAIL;

  afterEach(() => {
    if (originalDomain === undefined) {
      delete process.env.CRM_INBOUND_EMAIL_DOMAIN;
    } else {
      process.env.CRM_INBOUND_EMAIL_DOMAIN = originalDomain;
    }
    if (originalSender === undefined) {
      delete process.env.BREVO_SENDER_EMAIL;
    } else {
      process.env.BREVO_SENDER_EMAIL = originalSender;
    }
  });

  it("constructs plus-addressed Reply-To with custom domain, dealership slug, or fallback", () => {
    process.env.CRM_INBOUND_EMAIL_DOMAIN = "inbound.carfire.co.uk";
    const leadId = "11111111-2222-3333-4444-555555555555";

    expect(
      buildLeadReplyToAddress(leadId, {
        dealershipSlug: "southern-autos",
        customInboundDomain: "crm.southernautos.com.au",
      })
    ).toBe("reply+11111111-2222-3333-4444-555555555555@crm.southernautos.com.au");

    expect(
      buildLeadReplyToAddress(leadId, { dealershipSlug: "southern-autos" })
    ).toBe("southern-autos+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk");

    expect(buildLeadReplyToAddress(leadId)).toBe(
      "reply+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk"
    );

    delete process.env.CRM_INBOUND_EMAIL_DOMAIN;
    process.env.BREVO_SENDER_EMAIL = "sales@carfire.co.uk";
    expect(buildLeadReplyToAddress(leadId)).toBe("sales@carfire.co.uk");
  });

  it("builds 3-tier dealership inbound addresses and resolves slugs & custom domains", () => {
    const cfg = buildDealershipInboundConfig({
      dealershipSlug: "southern-auto-group",
      primaryDomain: "https://www.southernautos.com.au/",
      platformInboundDomain: "inbound.carfire.co.uk",
    });
    expect(cfg.platformInboundAddress).toBe("southern-auto-group@inbound.carfire.co.uk");
    expect(cfg.customInboundSubdomain).toBe("crm.southernautos.com.au");
    expect(cfg.customInboundAddress).toBe("leads@crm.southernautos.com.au");

    expect(
      extractDealershipSlugFromRecipients(
        ["southern-auto-group@inbound.carfire.co.uk"],
        "inbound.carfire.co.uk"
      )
    ).toBe("southern-auto-group");

    expect(
      extractDealershipSlugFromRecipients(
        ["southern-auto-group+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk"],
        "inbound.carfire.co.uk"
      )
    ).toBe("southern-auto-group");

    expect(
      extractDealershipSlugFromRecipients(
        ["reply+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk"],
        "inbound.carfire.co.uk"
      )
    ).toBeNull();

    expect(
      extractCustomDomainCandidatesFromRecipients(
        ["leads@crm.southernautos.com.au", "southern-autos@inbound.carfire.co.uk"],
        "inbound.carfire.co.uk"
      )
    ).toEqual(["crm.southernautos.com.au", "southernautos.com.au"]);
  });

  it("extracts lead UUIDs from recipient plus-addresses", () => {
    expect(
      extractLeadIdFromRecipients([
        "reply+aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@inbound.carfire.co.uk",
      ])
    ).toBe("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");

    expect(extractLeadIdFromRecipients(["info@carfire.co.uk"])).toBeNull();
  });

  it("strips Gmail/Outlook quoted reply chains and cleans HTML-only emails", () => {
    const raw = [
      "Yes, Saturday 11am works great for me!",
      "",
      "On Tue, Dec 23, 2026 at 10:00 AM Southern Auto Group <leads@carfire.co.uk> wrote:",
      "> Hi Liam, when suits for a test drive?",
    ].join("\n");

    expect(stripEmailQuotedReply(raw)).toBe("Yes, Saturday 11am works great for me!");

    const htmlOnly = "<p>Hi team,<br/>Can you send the PPSR report?</p>";
    expect(stripEmailQuotedReply("", htmlOnly)).toBe("Hi team,\nCan you send the PPSR report?");
  });

  it("parses Brevo Inbound Parsing webhook payloads cleanly", () => {
    const brevoPayload = {
      items: [
        {
          MessageId: "<msg-brevo-123@mail.gmail.com>",
          From: { Name: "Liam Cooper", Address: "liam@example.com" },
          To: [
            {
              Address:
                "reply+11111111-2222-3333-4444-555555555555@inbound.carfire.co.uk",
            },
          ],
          Subject: "Re: 2026 Toyota RAV4 GXL",
          ExtractedMarkdownMessage: "I can come in tomorrow at 2pm.",
        },
      ],
    };

    const parsed = parseInboundEmailWebhookPayload(brevoPayload);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      messageId: "<msg-brevo-123@mail.gmail.com>",
      fromEmail: "liam@example.com",
      fromName: "Liam Cooper",
      subject: "Re: 2026 Toyota RAV4 GXL",
      body: "I can come in tomorrow at 2pm.",
      matchedLeadId: "11111111-2222-3333-4444-555555555555",
    });
  });

  it("parses flat JSON webhooks (Cloudflare Email Workers / Resend / Mailgun)", () => {
    const flatPayload = {
      messageId: "cf-worker-99",
      from: '"Sarah Jane" <sarah@gmail.com>',
      to: "reply+99999999-8888-7777-6666-555555555555@inbound.carfire.co.uk",
      subject: "Re: Hyundai i30",
      text: "Is the price negotiable?\n\n-----Original Message-----\nOld text",
    };

    const parsed = parseInboundEmailWebhookPayload(flatPayload);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].fromEmail).toBe("sarah@gmail.com");
    expect(parsed[0].fromName).toBe("Sarah Jane");
    expect(parsed[0].body).toBe("Is the price negotiable?");
    expect(parsed[0].matchedLeadId).toBe("99999999-8888-7777-6666-555555555555");
  });

  it("includes inbound client emails and excludes internal automated staff alerts from chat timeline", () => {
    const activities: LeadActivityEntry[] = [
      {
        id: "staff-alert",
        activityType: "email_sent",
        details: {
          note: "Automated email alert sent to Dealer Owner (owner@dealer.com) [live]",
        },
        createdAt: "2026-12-23T05:00:00.000Z",
      },
      {
        id: "client-reply",
        activityType: "note",
        details: {
          channel: "email",
          direction: "inbound",
          fromEmail: "buyer@example.com",
          subject: "Re: 2026 Toyota RAV4",
          body: "Count me in for Saturday!",
        },
        createdAt: "2026-12-23T05:05:00.000Z",
      },
    ];

    const timeline = mapActivitiesToUnifiedTimeline(activities);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]).toMatchObject({
      channel: "email",
      direction: "inbound",
      fromEmail: "buyer@example.com",
      body: "Count me in for Saturday!",
    });
  });
});

describe("simulateInboundEmailReplyAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireTenantRole.mockResolvedValue({
      authorized: true,
      context: {
        userId: "user-1",
        dealershipId: "11111111-1111-1111-1111-111111111111",
        role: "owner",
      },
    } as never);
  });

  it("creates an inbound email activity for authorized staff", async () => {
    const res = await simulateInboundEmailReplyAction({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-1",
      fromEmail: "client@example.com",
      fromName: "Client Name",
      subject: "Re: RAV4",
      body: "See you Saturday!",
    });

    expect(res.success).toBe(true);
    expect(res.message?.direction).toBe("inbound");
    expect(res.message?.fromEmail).toBe("client@example.com");
    expect(res.activity?.details.channel).toBe("email");
  });
});
