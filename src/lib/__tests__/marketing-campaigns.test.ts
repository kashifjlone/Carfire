import { describe, expect, it } from "vitest";
import type { CrmContact } from "@/lib/crm/contacts";
import {
  appendEmailComplianceFooter,
  buildCompliantEmailHtml,
  buildCompliantSmsBody,
  buildUnsubscribeUrl,
  buildVehicleAnnouncementTemplate,
  filterBroadcastAudience,
  getSmsSegmentStats,
  normalizeOptOutRecipient,
  personalizeMessage,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from "@/lib/marketing/campaigns";

const SAMPLE_CONTACTS: CrmContact[] = [
  {
    id: "c1",
    name: "Sarah Connor",
    email: "Sarah@Example.com.au",
    phone: "0412 345 678",
    sources: ["Website Enquiry"],
    interests: [
      {
        leadId: "l1",
        vehicleTitle: "2023 Toyota RAV4 GXL SUV Hybrid",
        vehicleStockNumber: "S1001",
        source: "Website Enquiry",
        stage: "contacted",
        createdAt: "2026-12-01T00:00:00Z",
      },
    ],
    leadIds: ["l1"],
    leadCount: 1,
    latestLeadId: "l1",
    latestStage: "contacted",
    latestActivityAt: "2026-12-01T00:00:00Z",
    createdAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "c2",
    name: "Duplicate Sarah",
    email: "sarah@example.com.au",
    phone: "+61 412 345 678",
    sources: ["Facebook Lead Ad"],
    interests: [
      {
        leadId: "l2",
        vehicleTitle: "2022 Mazda CX-5 SUV",
        source: "Facebook Lead Ad",
        stage: "new",
        createdAt: "2026-12-02T00:00:00Z",
      },
    ],
    leadIds: ["l2"],
    leadCount: 1,
    latestLeadId: "l2",
    latestStage: "new",
    latestActivityAt: "2026-12-02T00:00:00Z",
    createdAt: "2026-12-02T00:00:00Z",
  },
  {
    id: "c3",
    name: "Mark Holden",
    email: "mark@example.com.au",
    phone: "0499 111 222",
    sources: ["Facebook Lead Ad"],
    interests: [
      {
        leadId: "l3",
        vehicleTitle: "2021 Ford Ranger Wildtrak Ute 4x4",
        vehicleStockNumber: "S1044",
        source: "Facebook Lead Ad",
        stage: "negotiating",
        createdAt: "2026-12-03T00:00:00Z",
      },
    ],
    leadIds: ["l3"],
    leadCount: 1,
    latestLeadId: "l3",
    latestStage: "negotiating",
    latestActivityAt: "2026-12-03T00:00:00Z",
    createdAt: "2026-12-03T00:00:00Z",
  },
  {
    id: "c4",
    name: "Opted Out Buyer",
    email: "optout@example.com.au",
    phone: "0488 000 111",
    sources: ["Website Enquiry"],
    interests: [
      {
        leadId: "l4",
        vehicleTitle: "2024 Subaru Forester SUV",
        source: "Website Enquiry",
        stage: "contacted",
        createdAt: "2026-12-04T00:00:00Z",
      },
    ],
    leadIds: ["l4"],
    leadCount: 1,
    latestLeadId: "l4",
    latestStage: "contacted",
    latestActivityAt: "2026-12-04T00:00:00Z",
    createdAt: "2026-12-04T00:00:00Z",
  },
  {
    id: "c5",
    name: "Won Customer",
    email: "won@example.com.au",
    phone: "0477 222 333",
    sources: ["Website Enquiry"],
    interests: [
      {
        leadId: "l5",
        vehicleTitle: "2022 Hyundai Tucson SUV",
        source: "Website Enquiry",
        stage: "won",
        createdAt: "2026-12-05T00:00:00Z",
      },
    ],
    leadIds: ["l5"],
    leadCount: 1,
    latestLeadId: "l5",
    latestStage: "won",
    latestActivityAt: "2026-12-05T00:00:00Z",
    createdAt: "2026-12-05T00:00:00Z",
  },
  {
    id: "c6",
    name: "Walk In No Phone",
    email: "walkin-123@walkin.local",
    phone: "",
    sources: ["Walk-In"],
    interests: [
      {
        leadId: "l6",
        vehicleTitle: "2020 Nissan X-Trail SUV",
        source: "Walk-In",
        stage: "new",
        createdAt: "2026-12-06T00:00:00Z",
      },
    ],
    leadIds: ["l6"],
    leadCount: 1,
    latestLeadId: "l6",
    latestStage: "new",
    latestActivityAt: "2026-12-06T00:00:00Z",
    createdAt: "2026-12-06T00:00:00Z",
  },
];

describe("Marketing Broadcast Campaigns (MKT-06)", () => {
  it("filters email audience by SUV keyword, deduplicates, excludes won, skips opt-outs, and ignores placeholder emails", () => {
    const result = filterBroadcastAudience({
      contacts: SAMPLE_CONTACTS,
      channel: "email",
      filter: {
        interestKeyword: "SUV",
        excludeWon: true,
      },
      optedOutRecipients: ["OPTOUT@example.com.au"],
    });

    expect(result.eligible).toHaveLength(1);
    expect(result.eligible[0].address).toBe("sarah@example.com.au");
    expect(result.skippedOptOut).toHaveLength(1);
    expect(result.skippedOptOut[0].address).toBe("optout@example.com.au");
    expect(result.missingContactCount).toBe(1); // Walk-in placeholder email
  });

  it("filters SMS audience with E.164 AU normalization and opt-out suppression", () => {
    const result = filterBroadcastAudience({
      contacts: SAMPLE_CONTACTS,
      channel: "sms",
      filter: {
        stage: "negotiating",
      },
      optedOutRecipients: ["0499 111 222"],
    });

    expect(result.eligible).toHaveLength(0);
    expect(result.skippedOptOut).toHaveLength(1);
    expect(result.skippedOptOut[0].address).toBe("+61499111222");
  });

  it("normalizes opt-out recipients and rejects placeholders or invalid AU mobiles", () => {
    expect(normalizeOptOutRecipient("email", "  Alice@Dealer.com.au ")).toBe("alice@dealer.com.au");
    expect(normalizeOptOutRecipient("email", "buyer@walkin.local")).toBeNull();
    expect(normalizeOptOutRecipient("sms", "0412 345 678")).toBe("+61412345678");
    expect(normalizeOptOutRecipient("sms", "0299998888")).toBeNull();
  });

  it("signs, verifies, and rejects tampered or expired HMAC unsubscribe tokens", () => {
    const token = signUnsubscribeToken({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      channel: "email",
      recipient: "Buyer@Example.com.au",
    });

    const verified = verifyUnsubscribeToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.dealershipId).toBe("11111111-1111-1111-1111-111111111111");
    expect(verified?.recipient).toBe("buyer@example.com.au");
    expect(verified?.channel).toBe("email");

    // Tampered token must fail closed
    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifyUnsubscribeToken(tampered)).toBeNull();

    // Expired token must fail closed
    const expired = signUnsubscribeToken(
      {
        dealershipId: "11111111-1111-1111-1111-111111111111",
        channel: "email",
        recipient: "buyer@example.com.au",
      },
      -1000
    );
    expect(verifyUnsubscribeToken(expired)).toBeNull();

    const url = buildUnsubscribeUrl("https://carfire.co.uk/", token);
    expect(url).toContain("https://carfire.co.uk/api/public/unsubscribe?t=");
  });

  it("generates ACL s 48 Drive-Away price templates without EGC prominence", () => {
    const vehicle = {
      id: "v1",
      year: 2024,
      make: "Toyota",
      model: "RAV4",
      variant: "GXL",
      stockNumber: "S1050",
      totalPriceCents: 4899000,
      odometerKm: 12500,
      slug: "2024-toyota-rav4-gxl-s1050",
    };

    const emailTpl = buildVehicleAnnouncementTemplate({
      channel: "email",
      templateType: "new_stock",
      dealershipName: "Southern Auto Group",
      vehicle,
      dealershipOrigin: "https://carfire.co.uk",
    });

    expect(emailTpl.subject).toContain("$48,990 Drive Away");
    expect(emailTpl.body).toContain("https://carfire.co.uk/vehicles/2024-toyota-rav4-gxl-s1050");
    expect(emailTpl.body).not.toMatch(/EGC/i);

    const smsTpl = buildVehicleAnnouncementTemplate({
      channel: "sms",
      templateType: "price_drop",
      dealershipName: "Southern Auto Group",
      vehicle,
      dealershipOrigin: "https://carfire.co.uk",
    });

    expect(smsTpl.body).toContain("$48,990 Drive Away");
    expect(smsTpl.body).toContain("Southern Auto Group");
  });

  it("enforces Spam Act 2003 footers, safe HTML escaping, personalization, and SMS segment counts", () => {
    expect(personalizeMessage("Hi {{name}}, check this out!", "Sarah Connor")).toBe(
      "Hi Sarah, check this out!"
    );

    const text = appendEmailComplianceFooter({
      textContent: "Fresh SUV stock!",
      dealershipName: "Southern Auto Group",
      dealershipAddress: "123 Main Rd, Sydney NSW 2000",
      unsubscribeUrl: "https://carfire.co.uk/api/public/unsubscribe?t=abc",
    });
    expect(text).toContain("Southern Auto Group");
    expect(text).toContain("123 Main Rd, Sydney NSW 2000");
    expect(text).toContain("Unsubscribe: https://carfire.co.uk/api/public/unsubscribe?t=abc");

    const html = buildCompliantEmailHtml({
      textContent: "Hello <script>alert(1)</script>",
      dealershipName: "Southern Auto",
      unsubscribeUrl: "https://carfire.co.uk/api/public/unsubscribe?t=abc",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Unsubscribe instantly");

    const sms = buildCompliantSmsBody({
      body: "New 2024 RAV4 just landed — $48,990 Drive Away!",
      dealershipName: "Southern Auto",
    });
    expect(sms.startsWith("Southern Auto:")).toBe(true);
    expect(sms).toContain("Reply STOP to opt out.");

    expect(getSmsSegmentStats("a".repeat(160))).toEqual({
      length: 160,
      segments: 1,
      isUnicode: false,
    });
    expect(getSmsSegmentStats("a".repeat(161)).segments).toBe(2);
    expect(getSmsSegmentStats("New stock 🚗").isUnicode).toBe(true);
  });
});
