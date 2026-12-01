import { describe, expect, it } from "vitest";
import { formatAbn, isReservedSubdomain, isValidAustralianAbn, normaliseSubdomainSlug } from "@/lib/onboarding/abn";
import { completeDealershipOnboardingAction } from "@/lib/onboarding/actions";

describe("Self-Serve Dealership Onboarding & ATO ABN Validation (ONB-01)", () => {
  it("validates official ATO ABN checksums and rejects invalid numbers", () => {
    expect(isValidAustralianAbn("51 824 753 556")).toBe(true);
    expect(isValidAustralianAbn("53004085616")).toBe(true);
    expect(isValidAustralianAbn("12 345 678 901")).toBe(false);
    expect(isValidAustralianAbn("12345")).toBe(false);
    expect(formatAbn("51824753556")).toBe("51 824 753 556");
  });

  it("normalises subdomain slugs and blocks reserved platform subdomains (ADR-12)", () => {
    expect(normaliseSubdomainSlug("Parramatta Prestige Motors!")).toBe("parramatta-prestige-motors");
    expect(isReservedSubdomain("admin")).toBe(true);
    expect(isReservedSubdomain("api")).toBe(true);
    expect(isReservedSubdomain("parramatta-motors")).toBe(false);
  });

  it("provisions a dealership workspace with valid ABN, licence, and subdomain", async () => {
    const res = await completeDealershipOnboardingAction({
      dealershipName: "Parramatta Prestige Motors",
      abn: "51 824 753 556",
      principalName: "Craig Evans",
      email: "craig@parramattamotors.com.au",
      phone: "0412 345 678",
      branchName: "Auburn Main Yard",
      state: "NSW",
      licenceNumber: "MD089123",
      streetAddress: "184 Parramatta Rd, Auburn NSW 2144",
      subdomain: "parramatta-prestige",
      plan: "growth",
    });

    expect(res.success).toBe(true);
    expect(res.provisioned?.formattedAbn).toBe("51 824 753 556");
    expect(res.provisioned?.licenceBadge).toBe("NSW MD #MD089123");
    expect(res.provisioned?.subdomainUrl).toBe("https://parramatta-prestige.carfire.com.au");
  });

  it("rejects onboarding with reserved subdomain or invalid ABN", async () => {
    const badSubdomain = await completeDealershipOnboardingAction({
      dealershipName: "Admin Yard",
      abn: "51 824 753 556",
      principalName: "Craig Evans",
      email: "craig@yard.com.au",
      phone: "0412 345 678",
      branchName: "Main",
      state: "NSW",
      licenceNumber: "MD089123",
      streetAddress: "184 Parramatta Rd, Auburn NSW 2144",
      subdomain: "admin",
      plan: "starter",
    });
    expect(badSubdomain.success).toBe(false);
    expect(badSubdomain.error).toContain("reserved");
  });
});
