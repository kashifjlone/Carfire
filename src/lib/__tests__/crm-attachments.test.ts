import { describe, expect, it } from "vitest";
import {
  buildChatAttachmentKey,
  extractChatAttachments,
  formatFileSize,
  isAllowedChatAttachmentMime,
  isImageAttachment,
  sanitizeAttachmentFilename,
} from "@/lib/crm/attachments";
import { mapActivitiesToPublicLiveChat } from "@/lib/crm/live-chat";
import { mapActivitiesToUnifiedTimeline } from "@/lib/crm/omnichannel";

describe("CRM & Storefront Chat File Attachments", () => {
  it("enforces strict MIME allowlist and blocks dangerous types like SVG/HTML/JS", () => {
    expect(isAllowedChatAttachmentMime("image/jpeg")).toBe(true);
    expect(isAllowedChatAttachmentMime("image/png")).toBe(true);
    expect(isAllowedChatAttachmentMime("image/webp")).toBe(true);
    expect(isAllowedChatAttachmentMime("application/pdf")).toBe(true);
    expect(
      isAllowedChatAttachmentMime(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      )
    ).toBe(true);

    expect(isAllowedChatAttachmentMime("image/svg+xml")).toBe(false);
    expect(isAllowedChatAttachmentMime("text/html")).toBe(false);
    expect(isAllowedChatAttachmentMime("application/javascript")).toBe(false);
    expect(isAllowedChatAttachmentMime("application/x-msdownload")).toBe(false);
    expect(isAllowedChatAttachmentMime("")).toBe(false);
  });

  it("constructs tenant-isolated R2 object keys and sanitizes filenames", () => {
    const key = buildChatAttachmentKey({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      leadId: "lead-123",
      fileUuid: "abc-999",
      extension: "PDF",
    });
    expect(key).toBe(
      "dealerships/11111111-1111-1111-1111-111111111111/chat-attachments/lead-123/abc-999.pdf"
    );

    expect(sanitizeAttachmentFilename("../../etc/passwd.pdf")).toBe(".._.._etc_passwd.pdf");
    expect(sanitizeAttachmentFilename("  PPSR Certificate (S1044).pdf ")).toBe(
      "PPSR Certificate (S1044).pdf"
    );
  });

  it("formats file sizes and identifies image vs document attachments", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe("2.50 MB");
    expect(isImageAttachment({ contentType: "image/webp" })).toBe(true);
    expect(isImageAttachment({ contentType: "application/pdf" })).toBe(false);
  });

  it("validates extracted attachments and drops malformed or javascript: URLs", () => {
    const result = extractChatAttachments([
      {
        url: "https://cdn.example.com/dealerships/d1/chat-attachments/l1/1.pdf",
        name: "PPSR.pdf",
        contentType: "application/pdf",
        sizeBytes: 120_000,
      },
      {
        url: "javascript:alert(1)",
        name: "bad.js",
        contentType: "text/plain",
        sizeBytes: 100,
      },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("PPSR.pdf");
  });

  it("projects attachment-only messages cleanly in both public Live Chat and CRM unified timeline", () => {
    const attachment = {
      url: "https://cdn.example.com/dealerships/d1/chat-attachments/l1/photo.webp",
      name: "trade-in-front.webp",
      contentType: "image/webp",
      sizeBytes: 245_000,
    };

    const publicBubbles = mapActivitiesToPublicLiveChat([
      {
        id: "act-1",
        created_at: "2026-12-28T11:00:00.000Z",
        details: {
          channel: "web_chat",
          direction: "inbound",
          senderName: "Kashif",
          body: "",
          attachments: [attachment],
        },
      },
    ]);
    expect(publicBubbles).toHaveLength(1);
    expect(publicBubbles[0].attachments).toHaveLength(1);
    expect(publicBubbles[0].attachments?.[0].name).toBe("trade-in-front.webp");

    const crmTimeline = mapActivitiesToUnifiedTimeline([
      {
        id: "act-2",
        activityType: "email_sent",
        createdAt: "2026-12-28T11:05:00.000Z",
        details: {
          channel: "email",
          direction: "outbound",
          subject: "PPSR Report",
          body: "Attached is your clear PPSR certificate.",
          attachments: [
            {
              url: "https://cdn.example.com/dealerships/d1/chat-attachments/l1/ppsr.pdf",
              name: "PPSR-S1044.pdf",
              contentType: "application/pdf",
              sizeBytes: 84_000,
            },
          ],
        },
      },
    ]);
    expect(crmTimeline).toHaveLength(1);
    expect(crmTimeline[0].attachments?.[0].name).toBe("PPSR-S1044.pdf");
  });
});
