import { describe, expect, it } from "vitest";
import { createHmac } from "crypto";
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
  META_LEAD_ADS_EXTRA_SCOPES,
  META_MESSAGING_EXTRA_SCOPES,
  META_PHASE1_SCOPES,
} from "@/lib/social/meta-graph";
import { mapConnectionRowToSummary } from "@/lib/social/service";
import {
  buildMetaLeadAdActivityNote,
  extractLeadgenNotifications,
  matchTenantVehicleForMetaLead,
  parseMetaLeadFieldData,
  verifyMetaWebhookSignature,
  verifyMetaWebhookToken,
} from "@/lib/social/lead-ads";
import {
  buildMetaDmPreview,
  extractMetaMessagingEvents,
  isWithinMeta24HourWindow,
  mapChatAttachmentToMetaPayload,
  META_MESSAGING_WINDOW_MS,
} from "@/lib/social/messaging";
import { mapActivitiesToUnifiedTimeline } from "@/lib/crm/omnichannel";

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

describe("Multi-Tenant Meta Lead Ads Webhook Ingestion — Phase 2", () => {
  it("verifies Meta X-Hub-Signature-256 HMAC signatures and GET hub.verify_token securely", () => {
    const appSecret = "super_secret_meta_app_key";
    const body = JSON.stringify({ object: "page", entry: [{ id: "123" }] });
    const sig = `sha256=${createHmac("sha256", appSecret).update(body, "utf8").digest("hex")}`;

    expect(
      verifyMetaWebhookSignature({ rawBody: body, signatureHeader: sig, appSecret })
    ).toBe(true);
    expect(
      verifyMetaWebhookSignature({
        rawBody: `${body} `,
        signatureHeader: sig,
        appSecret,
      })
    ).toBe(false);
    expect(
      verifyMetaWebhookSignature({
        rawBody: body,
        signatureHeader: "sha256=deadbeef",
        appSecret,
      })
    ).toBe(false);

    expect(verifyMetaWebhookToken("my_token_123", "my_token_123")).toBe(true);
    expect(verifyMetaWebhookToken("my_token_123", "other_token")).toBe(false);
  });

  it("extracts deduplicated leadgen webhook notifications and ignores non-leadgen fields", () => {
    const notifications = extractLeadgenNotifications({
      object: "page",
      entry: [
        {
          id: "page_999",
          changes: [
            { field: "feed", value: { post_id: "ignore_me" } },
            {
              field: "leadgen",
              value: {
                page_id: "page_999",
                leadgen_id: "lead_111",
                form_id: "form_222",
                ad_id: "ad_333",
                created_time: 1735550000,
              },
            },
            {
              field: "leadgen",
              value: {
                page_id: "page_999",
                leadgen_id: "lead_111",
                form_id: "form_222",
              },
            },
          ],
        },
      ],
    });

    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toEqual({
      pageId: "page_999",
      leadgenId: "lead_111",
      formId: "form_222",
      adId: "ad_333",
      createdTime: 1735550000,
    });
  });

  it("parses Meta Lead Ad fields, matches tenant inventory vehicles, and formats CRM activity notes", () => {
    const parsed = parseMetaLeadFieldData([
      { name: "first_name", values: ["Sarah"] },
      { name: "last_name", values: ["Connor"] },
      { name: "email", values: ["sarah@example.com.au"] },
      { name: "phone_number", values: ["+61412345678"] },
      { name: "vehicle_of_interest", values: ["2019 Ford Ranger Wildtrak #S1044"] },
      { name: "preferred_test_drive_day", values: ["Saturday morning"] },
    ]);

    expect(parsed.buyerName).toBe("Sarah Connor");
    expect(parsed.buyerEmail).toBe("sarah@example.com.au");
    expect(parsed.buyerPhone).toBe("+61412345678");
    expect(parsed.vehicleQuery).toBe("2019 Ford Ranger Wildtrak #S1044");
    expect(parsed.customAnswers).toHaveLength(2);

    const matched = matchTenantVehicleForMetaLead(
      [
        {
          id: "veh-1",
          branch_id: "branch-1",
          stock_number: "S1044",
          year: 2019,
          make: "Ford",
          model: "Ranger",
          variant: "Wildtrak",
          condition: "used",
        },
        {
          id: "veh-2",
          branch_id: "branch-1",
          stock_number: "S1099",
          year: 2022,
          make: "Toyota",
          model: "Hilux",
          variant: "SR5",
          condition: "used",
        },
      ],
      [parsed.vehicleQuery]
    );

    expect(matched?.id).toBe("veh-1");

    const note = buildMetaLeadAdActivityNote({
      platform: "instagram",
      parsed,
      campaignName: "Sydney Utes Dec",
      adName: "Ranger Wildtrak Drive Away",
      formName: "Book Test Drive Form",
      matchedVehicleTitle: "2019 Ford Ranger",
    });

    expect(note).toContain("Source: Instagram Lead Ad");
    expect(note).toContain("Vehicle: 2019 Ford Ranger");
    expect(note).toContain("Campaign: Sydney Utes Dec");
    expect(note).toContain("Preferred Test Drive Day: Saturday morning");
  });

  it("includes leads_retrieval scope only when requesting Lead Ads permission upgrade", () => {
    const standardUrl = new URL(
      buildMetaOAuthAuthorizeUrl({
        appId: "123",
        state: "st",
        redirectUri: "https://carfire.co.uk/api/admin/social/meta/callback",
      })
    );
    const standardScopes = (standardUrl.searchParams.get("scope") || "").split(",");
    expect(standardScopes).not.toContain("leads_retrieval");

    const leadAdsUrl = new URL(
      buildMetaOAuthAuthorizeUrl({
        appId: "123",
        state: "st",
        redirectUri: "https://carfire.co.uk/api/admin/social/meta/callback",
        includeLeadAds: true,
      })
    );
    const leadAdsScopes = (leadAdsUrl.searchParams.get("scope") || "").split(",");
    for (const extra of META_LEAD_ADS_EXTRA_SCOPES) {
      expect(leadAdsScopes).toContain(extra);
    }
  });
});

describe("Multi-Tenant Meta Messenger & Instagram DM Inbox — Phase 3", () => {
  it("extracts inbound Messenger and Instagram DM events while ignoring echoes, deleted messages, and duplicate mids", () => {
    const messengerEvents = extractMetaMessagingEvents({
      object: "page",
      entry: [
        {
          id: "fb_page_100",
          messaging: [
            {
              sender: { id: "psid_buyer_1" },
              recipient: { id: "fb_page_100" },
              timestamp: 1735600000000,
              message: {
                mid: "m_1",
                text: "Is the 2019 Ranger still available?",
              },
            },
            // Duplicate mid must be skipped
            {
              sender: { id: "psid_buyer_1" },
              recipient: { id: "fb_page_100" },
              timestamp: 1735600001000,
              message: { mid: "m_1", text: "Is the 2019 Ranger still available?" },
            },
            // Outbound echo must be ignored
            {
              sender: { id: "fb_page_100" },
              recipient: { id: "psid_buyer_1" },
              timestamp: 1735600002000,
              message: { mid: "m_echo", text: "Auto reply", is_echo: true },
            },
            // Deleted message must be ignored
            {
              sender: { id: "psid_buyer_1" },
              recipient: { id: "fb_page_100" },
              timestamp: 1735600003000,
              message: { mid: "m_del", text: "oops", is_deleted: true },
            },
          ],
        },
      ],
    });

    expect(messengerEvents).toHaveLength(1);
    expect(messengerEvents[0]).toMatchObject({
      platform: "messenger",
      businessAccountId: "fb_page_100",
      participantId: "psid_buyer_1",
      messageId: "m_1",
      text: "Is the 2019 Ranger still available?",
      attachments: [],
    });

    const igEvents = extractMetaMessagingEvents({
      object: "instagram",
      entry: [
        {
          id: "ig_biz_200",
          messaging: [
            {
              sender: { id: "igsid_buyer_2" },
              recipient: { id: "ig_biz_200" },
              timestamp: 1735600010000,
              message: {
                mid: "ig_m_1",
                attachments: [
                  {
                    type: "image",
                    payload: { url: "https://lookaside.fbsbx.com/photo.jpg" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(igEvents).toHaveLength(1);
    expect(igEvents[0].platform).toBe("instagram");
    expect(igEvents[0].attachments).toHaveLength(1);
    expect(igEvents[0].attachments[0].contentType).toBe("image/jpeg");
    expect(buildMetaDmPreview("", igEvents[0].attachments)).toBe(
      "[Attachment: Photo 1.jpg]"
    );
  });

  it("enforces Meta 24-hour customer reply window and maps outbound attachments safely", () => {
    const now = Date.now();
    const recentIso = new Date(now - 2 * 60 * 60 * 1000).toISOString();
    const expiredIso = new Date(now - META_MESSAGING_WINDOW_MS - 60_000).toISOString();

    expect(isWithinMeta24HourWindow(recentIso, now)).toBe(true);
    expect(isWithinMeta24HourWindow(expiredIso, now)).toBe(false);
    expect(isWithinMeta24HourWindow(null, now)).toBe(false);

    expect(
      mapChatAttachmentToMetaPayload({
        url: "https://cdn.carfire.co.uk/dealerships/1/photo.webp",
        contentType: "image/webp",
      })
    ).toEqual({
      type: "image",
      payload: {
        url: "https://cdn.carfire.co.uk/dealerships/1/photo.webp",
        is_reusable: false,
      },
    });

    expect(
      mapChatAttachmentToMetaPayload({
        url: "https://cdn.carfire.co.uk/dealerships/1/quote.pdf",
        contentType: "application/pdf",
      })
    ).toEqual({
      type: "file",
      payload: {
        url: "https://cdn.carfire.co.uk/dealerships/1/quote.pdf",
        is_reusable: false,
      },
    });

    expect(
      mapChatAttachmentToMetaPayload({
        url: "javascript:alert(1)",
        contentType: "image/png",
      })
    ).toBeNull();
  });

  it("includes messaging scopes only when requested and projects Messenger & IG DMs into the unified CRM timeline", () => {
    const dmUrl = new URL(
      buildMetaOAuthAuthorizeUrl({
        appId: "123",
        state: "st",
        redirectUri: "https://carfire.co.uk/api/admin/social/meta/callback",
        includeMessaging: true,
      })
    );
    const scopes = (dmUrl.searchParams.get("scope") || "").split(",");
    for (const extra of META_MESSAGING_EXTRA_SCOPES) {
      expect(scopes).toContain(extra);
    }

    const timeline = mapActivitiesToUnifiedTimeline([
      {
        id: "act-fb-1",
        activityType: "note",
        details: {
          channel: "messenger",
          direction: "inbound",
          senderName: "Liam",
          body: "Hi, can I inspect the Hilux today?",
        },
        createdAt: "2026-12-31T01:00:00.000Z",
      },
      {
        id: "act-ig-1",
        activityType: "note",
        details: {
          channel: "instagram",
          direction: "outbound",
          senderName: "Southern Auto Group",
          body: "Sure! We are open until 5:30pm.",
        },
        createdAt: "2026-12-31T01:02:00.000Z",
      },
    ]);

    expect(timeline).toHaveLength(2);
    expect(timeline[0]).toMatchObject({
      channel: "messenger",
      direction: "inbound",
      senderName: "Liam",
      status: "received",
    });
    expect(timeline[1]).toMatchObject({
      channel: "instagram",
      direction: "outbound",
      senderName: "Southern Auto Group",
      status: "sent",
    });
  });
});
