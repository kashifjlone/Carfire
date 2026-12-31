import { describe, expect, it } from "vitest";
import {
  buildWhatsAppPreview,
  extractWhatsAppWebhookEvents,
  formatWhatsAppDisplayPhone,
  isValidWhatsAppMediaId,
  isWithinWhatsApp24HourWindow,
  mapWhatsAppMediaToAttachments,
  normalizeWhatsAppRecipientPhone,
} from "@/lib/whatsapp/cloud-api";
import { mapActivitiesToUnifiedTimeline } from "@/lib/crm/omnichannel";

describe("WhatsApp Business Cloud API helpers", () => {
  it("normalizes Australian and international phone numbers to digits-only E.164", () => {
    expect(normalizeWhatsAppRecipientPhone("0412 345 678")).toBe("61412345678");
    expect(normalizeWhatsAppRecipientPhone("+61 412 345 678")).toBe("61412345678");
    expect(normalizeWhatsAppRecipientPhone("61412345678")).toBe("61412345678");
    expect(normalizeWhatsAppRecipientPhone("+44 7700 900077")).toBe("447700900077");
    expect(normalizeWhatsAppRecipientPhone("12345")).toBeNull();
    expect(normalizeWhatsAppRecipientPhone("")).toBeNull();
    expect(formatWhatsAppDisplayPhone("61412345678")).toBe("+61412345678");
  });

  it("extracts inbound text, image, document & interactive events while deduplicating wamid", () => {
    const payload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "998877665544",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  display_phone_number: "61290001111",
                  phone_number_id: "112233445566",
                },
                contacts: [
                  {
                    wa_id: "61412888999",
                    profile: { name: "Sarah Connor" },
                  },
                ],
                messages: [
                  {
                    id: "wamid.MSG001",
                    from: "61412888999",
                    timestamp: "1735600000",
                    type: "text",
                    text: { body: "Is the 2021 RAV4 still available?" },
                  },
                  // Duplicate webhook retry
                  {
                    id: "wamid.MSG001",
                    from: "61412888999",
                    timestamp: "1735600000",
                    type: "text",
                    text: { body: "Is the 2021 RAV4 still available?" },
                  },
                  {
                    id: "wamid.MSG002",
                    from: "61412888999",
                    timestamp: "1735600010",
                    type: "image",
                    image: {
                      id: "123456789012345",
                      mime_type: "image/jpeg",
                      caption: "Here is my trade-in car",
                    },
                  },
                  {
                    id: "wamid.MSG003",
                    from: "61412888999",
                    timestamp: "1735600020",
                    type: "document",
                    document: {
                      id: "987654321098765",
                      mime_type: "application/pdf",
                      filename: "finance-approval.pdf",
                    },
                  },
                  {
                    id: "wamid.MSG004",
                    from: "61412888999",
                    timestamp: "1735600030",
                    type: "interactive",
                    interactive: {
                      button_reply: { title: "Book Saturday 10am" },
                    },
                  },
                ],
                statuses: [
                  {
                    id: "wamid.OUT001",
                    recipient_id: "61412888999",
                    status: "delivered",
                    timestamp: "1735600040",
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const parsed = extractWhatsAppWebhookEvents(payload);
    expect(parsed.messages).toHaveLength(4);
    expect(parsed.messages[0]).toMatchObject({
      phoneNumberId: "112233445566",
      wabaId: "998877665544",
      messageId: "wamid.MSG001",
      fromPhone: "61412888999",
      profileName: "Sarah Connor",
      text: "Is the 2021 RAV4 still available?",
    });
    expect(parsed.messages[1].media).toHaveLength(1);
    expect(parsed.messages[1].media[0].isImage).toBe(true);
    expect(parsed.messages[2].media[0].filename).toBe("finance-approval.pdf");
    expect(parsed.messages[3].text).toBe("Book Saturday 10am");
    expect(parsed.statuses).toHaveLength(1);
    expect(parsed.statuses[0].status).toBe("delivered");
  });

  it("ignores non-WhatsApp webhook payloads safely", () => {
    const parsed = extractWhatsAppWebhookEvents({
      object: "page",
      entry: [{ id: "123", changes: [] }],
    });
    expect(parsed.messages).toHaveLength(0);
    expect(parsed.statuses).toHaveLength(0);
  });

  it("validates media IDs and builds authenticated proxy attachment URLs", () => {
    expect(isValidWhatsAppMediaId("123456789012")).toBe(true);
    expect(isValidWhatsAppMediaId("../etc/passwd")).toBe(false);
    expect(isValidWhatsAppMediaId("abc")).toBe(false);

    const mapped = mapWhatsAppMediaToAttachments([
      {
        id: "123456789012",
        mimeType: "image/jpeg",
        filename: "tradein.jpg",
        isImage: true,
      },
      {
        id: "bad-id",
        mimeType: "text/html",
        filename: "evil.html",
        isImage: false,
      },
    ]);
    expect(mapped).toHaveLength(1);
    expect(mapped[0].url).toBe("/api/admin/whatsapp/media/123456789012");
  });

  it("evaluates the 24-hour WhatsApp customer service window and previews", () => {
    const now = new Date("2026-12-31T12:00:00Z").getTime();
    expect(isWithinWhatsApp24HourWindow("2026-12-31T08:00:00Z", now)).toBe(true);
    expect(isWithinWhatsApp24HourWindow("2026-12-29T08:00:00Z", now)).toBe(false);
    expect(isWithinWhatsApp24HourWindow(null, now)).toBe(false);

    expect(buildWhatsAppPreview("Hello there")).toBe("Hello there");
    expect(
      buildWhatsAppPreview("", [{ name: "tradein.jpg" }])
    ).toBe("[Attachment: tradein.jpg]");
    expect(
      buildWhatsAppPreview("", [{ name: "a.jpg" }, { name: "b.pdf" }])
    ).toBe("[2 attachments]");
  });

  it("maps Cloud API inbound/outbound WhatsApp activities cleanly into the unified timeline", () => {
    const timeline = mapActivitiesToUnifiedTimeline([
      {
        id: "wa-in-1",
        activityType: "note",
        createdAt: "2026-12-31T10:00:00.000Z",
        details: {
          channel: "whatsapp",
          direction: "inbound",
          mode: "cloud_api",
          senderName: "Liam",
          body: "Can I view the Hilux today?",
        },
      },
      {
        id: "wa-out-1",
        activityType: "note",
        createdAt: "2026-12-31T10:02:00.000Z",
        details: {
          channel: "whatsapp",
          direction: "outbound",
          mode: "cloud_api",
          senderName: "Sales Team",
          body: "Yes! We are open until 5:30pm.",
        },
      },
      {
        id: "wa-out-legacy",
        activityType: "whatsapp_click",
        createdAt: "2026-12-31T10:05:00.000Z",
        details: {
          channel: "whatsapp",
          direction: "outbound",
          body: "Fallback wa.me ping",
        },
      },
    ]);

    expect(timeline).toHaveLength(3);
    expect(timeline[0]).toMatchObject({
      channel: "whatsapp",
      direction: "inbound",
      status: "received",
      senderName: "Liam",
    });
    expect(timeline[1]).toMatchObject({
      channel: "whatsapp",
      direction: "outbound",
      status: "cloud_api",
    });
    expect(timeline[2]).toMatchObject({
      channel: "whatsapp",
      direction: "outbound",
      status: "opened_whatsapp",
    });
  });
});
