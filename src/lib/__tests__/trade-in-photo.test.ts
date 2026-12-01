import { describe, expect, it } from "vitest";
import { buildTradeInPhotoKey } from "@/lib/storage/s3";
import { generateTradeInPhotoPresign } from "@/lib/trade-in/photo-upload";
import { submitTradeInAction } from "@/lib/trade-in/actions";

describe("Trade-In Private Photo Upload (TRD-02 / ADR-34)", () => {
  it("constructs private R2 key prefix for trade-in photos", () => {
    const key = buildTradeInPhotoKey({
      dealershipId: "d-123",
      appraisalId: "trd-999",
      slot: "odometer",
      extension: "webp",
    });
    expect(key).toBe("private/dealerships/d-123/trade-ins/trd-999/odometer.webp");
  });

  it("issues short-lived presigned URL for valid JPEG/PNG/WebP under 10MB", async () => {
    const res = await generateTradeInPhotoPresign({
      dealershipId: "00000000-0000-0000-0000-000000000001",
      appraisalId: "trd-12345",
      slot: "front",
      contentType: "image/jpeg",
      sizeBytes: 1024 * 500,
    });
    expect(res.success).toBe(true);
    expect(res.key).toBe("private/dealerships/00000000-0000-0000-0000-000000000001/trade-ins/trd-12345/front.jpg");
    expect(res.uploadUrl).toContain("X-Amz-Expires=120");
  });

  it("rejects SVG, PDF, and oversized >10MB files", async () => {
    const badMime = await generateTradeInPhotoPresign({
      appraisalId: "trd-12345",
      slot: "front",
      contentType: "image/svg+xml",
      sizeBytes: 2048,
    });
    expect(badMime.success).toBe(false);

    const tooLarge = await generateTradeInPhotoPresign({
      appraisalId: "trd-12345",
      slot: "rear",
      contentType: "image/png",
      sizeBytes: 12 * 1024 * 1024,
    });
    expect(tooLarge.success).toBe(false);
  });

  it("rejects trade-in submission with non-private R2 photo keys", async () => {
    const res = await submitTradeInAction({
      vehicleTitle: "2021 Toyota RAV4",
      name: "Liam O'Connor",
      email: "liam@example.com.au",
      phone: "0412 345 678",
      rego: "DLN882",
      regoState: "NSW",
      make: "Mazda",
      model: "3",
      year: 2018,
      odometerKm: 65000,
      condition: "good",
      photos: [{ slot: "front", key: "public/spoofed/front.jpg" }],
      honeypot: "",
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain("private R2 prefix");
  });
});
