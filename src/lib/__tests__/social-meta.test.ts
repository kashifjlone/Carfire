import { describe, expect, it } from "vitest";
import {
  decryptSocialToken,
  encryptSocialToken,
  generateOAuthNonce,
  signMetaOAuthState,
  verifyMetaOAuthState,
} from "@/lib/social/token-crypto";
import {
  buildDealershipVehicleUrl,
  buildVehicleSocialCaption,
  resolvePublicMediaUrl,
} from "@/lib/social/caption-builder";
import {
  buildMetaOAuthAuthorizeUrl,
  META_PHASE1_SCOPES,
} from "@/lib/social/meta-graph";
import { mapConnectionRowToSummary } from "@/lib/social/service";

describe("Multi-Tenant Meta (Facebook & Instagram) Publishing — Phase 1", () => {
  it("encrypts and decrypts Meta Page Access Tokens with AES-256-GCM and rejects tampering", () => {
    const rawToken = "EAAGm0PX4ZCpsBA_sample_long_lived_page_token_123456";
    const encrypted = encryptSocialToken(rawToken);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(rawToken);
    expect(decryptSocialToken(encrypted)).toBe(rawToken);

    // Tampered ciphertext must fail authentication tag verification
    const tampered = `${encrypted.slice(0, -3)}XYZ`;
    expect(decryptSocialToken(tampered)).toBeNull();
    expect(decryptSocialToken("not-a-valid-token")).toBeNull();
  });

  it("signs and verifies tenant-bound Meta OAuth CSRF state tokens and rejects tampered/expired state", () => {
    const nonce = generateOAuthNonce();
    const state = signMetaOAuthState({
      dealershipId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      nonce,
    });

    const verified = verifyMetaOAuthState(state);
    expect(verified).not.toBeNull();
    expect(verified?.dealershipId).toBe("11111111-1111-1111-1111-111111111111");
    expect(verified?.nonce).toBe(nonce);

    // Tampered signature must fail
    expect(verifyMetaOAuthState(`${state}x`)).toBeNull();

    // Expired state must fail
    const expired = signMetaOAuthState(
      {
        dealershipId: "11111111-1111-1111-1111-111111111111",
        userId: "22222222-2222-2222-2222-222222222222",
        nonce,
      },
      -1000
    );
    expect(verifyMetaOAuthState(expired)).toBeNull();
  });

  it("builds official Meta OAuth dialog URL with Phase 1 Page + Instagram publishing scopes", () => {
    const url = new URL(
      buildMetaOAuthAuthorizeUrl({
        appId: "1234567890",
        state: "signed-state-token",
        redirectUri: "https://carfire.co.uk/api/admin/social/meta/callback",
      })
    );

    expect(url.hostname).toBe("www.facebook.com");
    expect(url.searchParams.get("client_id")).toBe("1234567890");
    expect(url.searchParams.get("state")).toBe("signed-state-token");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://carfire.co.uk/api/admin/social/meta/callback"
    );

    const scopes = (url.searchParams.get("scope") || "").split(",");
    for (const requiredScope of META_PHASE1_SCOPES) {
      expect(scopes).toContain(requiredScope);
    }
  });

  it("generates ACL s 48 Drive-Away compliant captions and canonical custom-domain VDP links", () => {
    const customDomainUrl = buildDealershipVehicleUrl({
      slug: "2019-ford-ranger-wildtrak-s1044",
      primaryDomain: "southernautogroup.com.au",
    });
    expect(customDomainUrl).toBe(
      "https://southernautogroup.com.au/vehicles/2019-ford-ranger-wildtrak-s1044"
    );

    const r2Photo = resolvePublicMediaUrl(
      "dealerships/1111/vehicles/2222/front.webp",
      "https://cdn.carfire.co.uk"
    );
    expect(r2Photo).toBe(
      "https://cdn.carfire.co.uk/dealerships/1111/vehicles/2222/front.webp"
    );

    const caption = buildVehicleSocialCaption({
      vehicle: {
        year: 2019,
        make: "Ford",
        model: "Ranger",
        variant: "Wildtrak 4x4",
        total_price_cents: 4899000,
        odometer_km: 82000,
        transmission: "automatic",
        fuel_type: "diesel",
        body_type: "ute",
        stock_number: "S1044",
        condition: "used",
        ppsr_status: "clear",
        features: ["Apple CarPlay", "360 Camera"],
        public_description: "Immaculate one-owner Wildtrak with full service history.",
      },
      dealershipName: "Southern Auto Group",
      vehicleUrl: customDomainUrl,
      postType: "new_arrival",
      hashtags: "#SydneyCars #DriveAway",
    });

    expect(caption).toContain("🚗 JUST ARRIVED — 2019 Ford Ranger Wildtrak 4x4");
    expect(caption).toContain("$48,990 Drive Away");
    expect(caption).toContain("Clear PPSR Title Verified");
    expect(caption).toContain(customDomainUrl);
    expect(caption).toContain("#Ford");
    expect(caption).toContain("#FordRanger");

    const soldCaption = buildVehicleSocialCaption({
      vehicle: {
        year: 2019,
        make: "Ford",
        model: "Ranger",
        variant: "Wildtrak 4x4",
        total_price_cents: 4899000,
        odometer_km: 82000,
        transmission: "automatic",
        fuel_type: "diesel",
        body_type: "ute",
        stock_number: "S1044",
        condition: "used",
        ppsr_status: "clear",
        features: [],
        public_description: null,
      },
      dealershipName: "Southern Auto Group",
      vehicleUrl: customDomainUrl,
      postType: "just_sold",
    });
    expect(soldCaption).toContain("✅ JUST SOLD!");
    expect(soldCaption).toContain("Southern Auto Group");
  });

  it("projects social_connections DB rows into safe tenant summaries without leaking encrypted tokens", () => {
    const summary = mapConnectionRowToSummary({
      id: "conn-1",
      dealership_id: "11111111-1111-1111-1111-111111111111",
      provider: "meta",
      status: "connected",
      facebook_page_id: "99887766",
      facebook_page_name: "Southern Auto Group Sydney",
      instagram_account_id: "55443322",
      instagram_username: "southernautogroup",
      access_token_encrypted: "v1:secret:cipher:should-never-leak",
      auto_post_on_publish: true,
      auto_post_targets: ["facebook", "instagram"],
      default_hashtags: "#SydneyCars #DriveAway",
      connected_at: "2026-12-30T05:00:00.000Z",
    });

    expect(summary.facebookPageName).toBe("Southern Auto Group Sydney");
    expect(summary.instagramUsername).toBe("southernautogroup");
    expect(summary.autoPostOnPublish).toBe(true);
    expect(summary.autoPostTargets).toEqual(["facebook", "instagram"]);
    expect("access_token_encrypted" in summary).toBe(false);
    expect(JSON.stringify(summary)).not.toContain("should-never-leak");
  });
});
