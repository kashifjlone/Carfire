import { describe, expect, it } from "vitest";
import { buildVehicleVdpUrl, buildWindowCardData, generateQrCodeSvg } from "@/lib/compliance/window-card";

describe("Windscreen Window Card & QR Generator (CMP-07)", () => {
  const sampleVehicle = {
    slug: "2021-toyota-rav4-gxl-s1042",
    year: 2021,
    odometer_km: 48500,
    body_type: "suv" as const,
    ppsr_status: "clear" as const,
    ppsr_checked_at: "2026-11-25T10:00:00Z",
    statutory_warranty_class: "nsw_standard" as const,
  };

  it("builds canonical VDP URL without duplicate slashes", () => {
    expect(buildVehicleVdpUrl("/2021-toyota-rav4-gxl-s1042", "https://carfire-australia.vercel.app/")).toBe(
      "https://carfire-australia.vercel.app/vehicles/2021-toyota-rav4-gxl-s1042"
    );
  });

  it("generates NSW Form 5 data with buyer-safe PPSR copy (no forbidden guarantee claims)", () => {
    const data = buildWindowCardData(
      sampleVehicle,
      {
        dealershipName: "Peninsula Motor Group Pty Ltd",
        licenceNumber: "089123",
        phone: "(02) 9876 5432",
        address: "184 Parramatta Rd, Auburn NSW",
        state: "NSW",
      },
      2026
    );

    expect(data.formTitle).toContain("Form 5");
    expect(data.licenceLabel).toBe("NSW MD #089123");
    expect(data.warranty.isEligible).toBe(true);
    expect(data.hasClearPpsr).toBe(true);
    expect(data.ppsrBuyerCopy).toContain("PPSR search completed on");
    expect(data.ppsrBuyerCopy).not.toContain("Guaranteed Clear Title");
  });

  it("switches to VIC LMCT Form 4 and QLD Form 12 Class B for older high-km vehicles", () => {
    const vicData = buildWindowCardData(
      sampleVehicle,
      {
        dealershipName: "Melbourne Motors",
        licenceNumber: "11223",
        phone: "(03) 9000 1111",
        address: "Melbourne VIC",
        state: "VIC",
      },
      2026
    );
    expect(vicData.licenceLabel).toBe("VIC LMCT #11223");
    expect(vicData.formTitle).toContain("Form 4");

    const qldOldData = buildWindowCardData(
      { ...sampleVehicle, year: 2012, odometer_km: 185000, ppsr_status: "not_checked" },
      {
        dealershipName: "Brisbane Yard",
        licenceNumber: "44556",
        phone: "(07) 3000 2222",
        address: "Brisbane QLD",
        state: "QLD",
      },
      2026
    );
    expect(qldOldData.formTitle).toContain("Form 12");
    expect(qldOldData.warranty.warrantyClass).toContain("Class B");
    expect(qldOldData.hasClearPpsr).toBe(false);
  });

  it("renders a valid SVG QR code offline", async () => {
    const svg = await generateQrCodeSvg("https://carfire-australia.vercel.app/vehicles/2021-toyota-rav4-gxl-s1042");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });
});
