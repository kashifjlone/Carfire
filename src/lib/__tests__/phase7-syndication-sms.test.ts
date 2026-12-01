import { describe, expect, it } from "vitest";
import { SAMPLE_VEHICLES } from "@/lib/inventory/mock-data";
import {
  generateAutotraderCsv,
  generateCarsalesTplsXml,
  generateDriveJsonFeed,
} from "@/lib/feeds/portal-syndication";
import {
  appendSpamActFooter,
  isSmsOptOutKeyword,
  normaliseAuMobileToE164,
} from "@/lib/crm/sms";
import { sendLeadSmsAction, simulateInboundSmsReplyAction } from "@/lib/crm/sms-actions";

describe("Phase 7: Portal Syndication Feeds (FED-02)", () => {
  it("generates Carsales TPLS XML excluding draft stock and enforcing DriveAwayPrice", () => {
    const xml = generateCarsalesTplsXml({
      vehicles: SAMPLE_VEHICLES,
      siteUrl: "https://carfire-australia.vercel.app",
      dealershipName: "Peninsula Motor Group",
      dealerLicence: "NSW MD #089123",
    });

    expect(xml).toContain("<CarsalesTPLSFeed>");
    expect(xml).toContain("<DriveAwayPrice>34990.00</DriveAwayPrice>");
    expect(xml).toContain("S-1042");
    expect(xml).not.toContain("S-1044"); // Draft Ford Ranger excluded
  });

  it("generates Autotrader/Gumtree CSV and Drive.com.au JSON feeds", () => {
    const csv = generateAutotraderCsv({
      vehicles: SAMPLE_VEHICLES,
      siteUrl: "https://carfire-australia.vercel.app",
      dealerLicence: "NSW MD #089123",
    });
    expect(csv).toContain("stock_number,vin,year,make");
    expect(csv).toContain("34990.00");
    expect(csv).not.toContain("S-1044");

    const json = generateDriveJsonFeed({
      vehicles: SAMPLE_VEHICLES,
      siteUrl: "https://carfire-australia.vercel.app",
      dealershipName: "Peninsula Motor Group",
      dealerLicence: "NSW MD #089123",
    });
    expect(json.count).toBe(2);
    expect(json.listings[0].driveAwayPriceAud).toBe(34990);
  });
});

describe("Phase 7: Two-Way SMS & Spam Act STOP Compliance (CRM-07)", () => {
  it("normalises Australian mobile numbers to E.164 and detects STOP keywords", () => {
    expect(normaliseAuMobileToE164("0412 345 678")).toBe("+61412345678");
    expect(normaliseAuMobileToE164("+61412345678")).toBe("+61412345678");
    expect(normaliseAuMobileToE164("12345")).toBeNull();

    expect(isSmsOptOutKeyword("STOP")).toBe(true);
    expect(isSmsOptOutKeyword("unsubscribe.")).toBe(true);
    expect(isSmsOptOutKeyword("Yes, Saturday 10am works")).toBe(false);
    expect(appendSpamActFooter("Hi Daniel!")).toContain("Reply STOP to opt out.");
  });

  it("blocks outbound SMS immediately after buyer replies STOP", async () => {
    const leadId = "lead-sms-test";
    const phone = "0499 111 222";

    const firstSend = await sendLeadSmsAction({
      leadId,
      toPhone: phone,
      message: "Hi, is Saturday 11am good for a test drive?",
    });
    expect(firstSend.success).toBe(true);
    expect(firstSend.thread?.length).toBe(1);

    const stopReply = await simulateInboundSmsReplyAction({
      leadId,
      fromPhone: phone,
      body: "STOP",
    });
    expect(stopReply.success).toBe(true);
    expect(stopReply.optedOut).toBe(true);

    const blockedSend = await sendLeadSmsAction({
      leadId,
      toPhone: phone,
      message: "Following up again!",
    });
    expect(blockedSend.success).toBe(false);
    expect(blockedSend.optedOut).toBe(true);
    expect(blockedSend.error).toContain("Spam Act 2003");
  });
});
