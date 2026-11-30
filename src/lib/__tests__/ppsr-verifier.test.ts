import { describe, it, expect } from "vitest";
import { isValidAustralianVin, performPpsrAndNevdisSearch } from "@/lib/ppsr/verifier";
import { runVehiclePpsrCheckAction, getPpsrCertificateForVin } from "@/lib/ppsr/actions";

describe("PPSR & NEVDIS Government Title Verification Engine", () => {
  it("validates Australian 17-character VIN according to ISO 3779 / ADR 61", () => {
    // Valid Australian VINs
    expect(isValidAustralianVin("6T1AA11A11A111111")).toBe(true);
    expect(isValidAustralianVin("JM0KE2W7600123456")).toBe(true);
    expect(isValidAustralianVin("WBA3A5C55FP123456")).toBe(true);

    // Invalid length
    expect(isValidAustralianVin("6T1AA11A11A11111")).toBe(false); // 16 chars
    expect(isValidAustralianVin("6T1AA11A11A1111111")).toBe(false); // 18 chars

    // Disallowed characters (I, O, Q) per international standards
    expect(isValidAustralianVin("6T1AA11A1IA111111")).toBe(false); // contains 'I'
    expect(isValidAustralianVin("6T1AA11A1OA111111")).toBe(false); // contains 'O'
    expect(isValidAustralianVin("6T1AA11A1QA111111")).toBe(false); // contains 'Q'
  });

  it("generates compliant PPSR certificate with clear title & NEVDIS records", () => {
    const cert = performPpsrAndNevdisSearch({
      vin: "6T1AA11A11A111111",
      make: "Toyota",
      model: "RAV4",
      year: 2021,
    });

    expect(cert.certificateNumber).toMatch(/^PPSR-\d{14}-\d{6}$/);
    expect(cert.vin).toBe("6T1AA11A11A111111");
    expect(cert.overallStatus).toBe("clear");
    expect(cert.hasFinancialEncumbrance).toBe(false);
    expect(cert.securityInterests).toHaveLength(0);
    expect(cert.nevdis.stolenStatus).toBe("NOT_REPORTED_STOLEN");
    expect(cert.nevdis.writtenOffStatus).toBe("NO_RECORD");
    expect(cert.disclaimer).toContain("Personal Property Securities Act 2009");
  });

  it("identifies registered security interests when vehicle has money owing", () => {
    const cert = performPpsrAndNevdisSearch({
      vin: "JM0KE2W7600123456",
      make: "Mazda",
      model: "CX-5",
      year: 2020,
      forceEncumbrance: true,
    });

    expect(cert.overallStatus).toBe("interest_registered");
    expect(cert.hasFinancialEncumbrance).toBe(true);
    expect(cert.securityInterests).toHaveLength(1);
    expect(cert.securityInterests[0].securedPartyName).toBe("Macquarie Leasing Pty Ltd");
  });

  it("executes server action, caches certificate, and verifies retrieval", async () => {
    const vin = "6T1AA11A11A111111";
    const res = await runVehiclePpsrCheckAction({
      vehicleId: "33333333-3333-3333-3333-333333333301",
      vin,
      make: "Toyota",
      model: "RAV4",
      year: 2021,
    });

    expect(res.success).toBe(true);
    expect(res.certificate).toBeDefined();
    expect(res.certificate?.vin).toBe(vin);

    const cached = await getPpsrCertificateForVin(vin);
    expect(cached).toBeDefined();
    expect(cached?.certificateNumber).toBe(res.certificate?.certificateNumber);
  });
});
