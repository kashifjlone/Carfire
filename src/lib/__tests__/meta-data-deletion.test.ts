import { createHmac } from "crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  _resetMemoryDeletionLogForTests,
  generateDeletionConfirmationCode,
  getMetaDataDeletionStatus,
  hashMetaUserId,
  isValidConfirmationCode,
  parseAndVerifyMetaSignedRequest,
  resolveSafePublicOrigin,
} from "@/lib/social/data-deletion";
import { POST as dataDeletionPost } from "@/app/api/webhooks/meta/data-deletion/route";
import { POST as deauthorizePost } from "@/app/api/webhooks/meta/deauthorize/route";

function makeSignedRequest(payload: Record<string, unknown>, secret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");
  return `${sig}.${encodedPayload}`;
}

describe("Meta App Review — Data Deletion & Deauthorize signed_request", () => {
  const originalMetaSecret = process.env.META_APP_SECRET;
  const originalWaSecret = process.env.META_WHATSAPP_APP_SECRET;

  afterEach(() => {
    _resetMemoryDeletionLogForTests();
    if (originalMetaSecret === undefined) delete process.env.META_APP_SECRET;
    else process.env.META_APP_SECRET = originalMetaSecret;
    if (originalWaSecret === undefined) delete process.env.META_WHATSAPP_APP_SECRET;
    else process.env.META_WHATSAPP_APP_SECRET = originalWaSecret;
  });

  it("verifies valid signed_request from primary Carfire Meta App secret", () => {
    const signedRequest = makeSignedRequest(
      { algorithm: "HMAC-SHA256", issued_at: 1735700000, user_id: "10229988776655" },
      "primary_secret_123"
    );

    const res = parseAndVerifyMetaSignedRequest({
      signedRequest,
      secrets: [
        { appSource: "meta_social", secret: "primary_secret_123" },
        { appSource: "whatsapp", secret: "wa_secret_456" },
      ],
    });

    expect(res).toEqual({
      valid: true,
      userId: "10229988776655",
      appSource: "meta_social",
      issuedAt: 1735700000,
    });
  });

  it("verifies valid signed_request from dedicated Carfire WA Meta App secret", () => {
    const signedRequest = makeSignedRequest(
      { algorithm: "hmac-sha256", user_id: "998877665544" },
      "wa_secret_456"
    );

    const res = parseAndVerifyMetaSignedRequest({
      signedRequest,
      secrets: [
        { appSource: "meta_social", secret: "primary_secret_123" },
        { appSource: "whatsapp", secret: "wa_secret_456" },
      ],
    });

    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.appSource).toBe("whatsapp");
      expect(res.userId).toBe("998877665544");
    }
  });

  it("rejects tampered payload, wrong secret, wrong algorithm, and malformed input", () => {
    const valid = makeSignedRequest(
      { algorithm: "HMAC-SHA256", user_id: "123456" },
      "secret_a"
    );
    const [sig] = valid.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "999999" }),
      "utf8"
    ).toString("base64url");

    expect(
      parseAndVerifyMetaSignedRequest({
        signedRequest: `${sig}.${tamperedPayload}`,
        secrets: [{ appSource: "meta_social", secret: "secret_a" }],
      }).valid
    ).toBe(false);

    expect(
      parseAndVerifyMetaSignedRequest({
        signedRequest: valid,
        secrets: [{ appSource: "meta_social", secret: "wrong_secret" }],
      }).valid
    ).toBe(false);

    const badAlgo = makeSignedRequest(
      { algorithm: "HS512", user_id: "123456" },
      "secret_a"
    );
    expect(
      parseAndVerifyMetaSignedRequest({
        signedRequest: badAlgo,
        secrets: [{ appSource: "meta_social", secret: "secret_a" }],
      }).valid
    ).toBe(false);

    expect(
      parseAndVerifyMetaSignedRequest({
        signedRequest: "not-a-valid-token",
        secrets: [{ appSource: "meta_social", secret: "secret_a" }],
      }).valid
    ).toBe(false);

    const missingUser = makeSignedRequest({ algorithm: "HMAC-SHA256" }, "secret_a");
    expect(
      parseAndVerifyMetaSignedRequest({
        signedRequest: missingUser,
        secrets: [{ appSource: "meta_social", secret: "secret_a" }],
      }).valid
    ).toBe(false);
  });

  it("generates opaque non-PII confirmation codes and deterministic user hashes", () => {
    const userId = "102233445566";
    const code = generateDeletionConfirmationCode(userId, 1735700000000);
    expect(isValidConfirmationCode(code)).toBe(true);
    expect(code).not.toContain(userId);
    expect(isValidConfirmationCode("invalid_123")).toBe(false);

    const h1 = hashMetaUserId(userId);
    const h2 = hashMetaUserId(userId);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toContain(userId);
  });

  it("resolves safe public origin and rejects malformed forwarded hosts", () => {
    const goodReq = new Request("http://internal:3000/api/webhooks/meta/data-deletion", {
      headers: {
        "x-forwarded-host": "carfire.co.uk",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveSafePublicOrigin(goodReq)).toBe("https://carfire.co.uk");

    const badReq = new Request("https://carfire.co.uk/api/webhooks/meta/data-deletion", {
      headers: {
        "x-forwarded-host": "evil.com/path?x=1",
        "x-forwarded-proto": "javascript",
      },
    });
    expect(resolveSafePublicOrigin(badReq)).toBe("https://carfire.co.uk");
  });

  it("POST /api/webhooks/meta/data-deletion returns Meta-required JSON and records lookup status", async () => {
    process.env.META_APP_SECRET = "meta_test_secret";
    process.env.META_WHATSAPP_APP_SECRET = "wa_test_secret";

    const signedRequest = makeSignedRequest(
      { algorithm: "HMAC-SHA256", user_id: "5566778899" },
      "meta_test_secret"
    );

    const formBody = new URLSearchParams({ signed_request: signedRequest });
    const req = new Request("https://carfire.co.uk/api/webhooks/meta/data-deletion", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
    });

    const res = await dataDeletionPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string; confirmation_code: string };

    expect(isValidConfirmationCode(json.confirmation_code)).toBe(true);
    expect(json.url).toBe(
      `https://carfire.co.uk/data-deletion?code=${json.confirmation_code}`
    );

    const status = await getMetaDataDeletionStatus(json.confirmation_code);
    expect(status).not.toBeNull();
    expect(status?.confirmationCode).toBe(json.confirmation_code);
    expect(status?.appSource).toBe("meta_social");
    expect(JSON.stringify(status)).not.toContain("5566778899");
  });

  it("POST /api/webhooks/meta/data-deletion rejects invalid signature (403) and missing field (400)", async () => {
    process.env.META_APP_SECRET = "meta_test_secret";

    const missingReq = new Request(
      "https://carfire.co.uk/api/webhooks/meta/data-deletion",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "",
      }
    );
    expect((await dataDeletionPost(missingReq)).status).toBe(400);

    const forged = makeSignedRequest(
      { algorithm: "HMAC-SHA256", user_id: "5566778899" },
      "forged_secret"
    );
    const forgedReq = new Request(
      "https://carfire.co.uk/api/webhooks/meta/data-deletion",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ signed_request: forged }).toString(),
      }
    );
    expect((await dataDeletionPost(forgedReq)).status).toBe(403);
  });

  it("POST /api/webhooks/meta/deauthorize verifies signature and logs deauthorize event", async () => {
    process.env.META_APP_SECRET = "meta_test_secret";
    process.env.META_WHATSAPP_APP_SECRET = "wa_test_secret";

    const signedRequest = makeSignedRequest(
      { algorithm: "HMAC-SHA256", user_id: "7788990011" },
      "wa_test_secret"
    );
    const req = new Request("https://carfire.co.uk/api/webhooks/meta/deauthorize", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ signed_request: signedRequest }).toString(),
    });

    const res = await deauthorizePost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; confirmation_code: string };
    expect(json.ok).toBe(true);
    expect(isValidConfirmationCode(json.confirmation_code)).toBe(true);

    const status = await getMetaDataDeletionStatus(json.confirmation_code);
    expect(status?.appSource).toBe("deauthorize");
  });
});
