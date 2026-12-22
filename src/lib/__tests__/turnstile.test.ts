import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isTurnstileSiteKeyConfigured,
  verifyTurnstileToken,
} from "@/lib/security/turnstile";

describe("Cloudflare Turnstile helpers & server verification", () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY;
  const originalFetch = global.fetch;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalSecret;
    }
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("detects configured vs placeholder/mock Turnstile site keys", () => {
    expect(isTurnstileSiteKeyConfigured(undefined)).toBe(false);
    expect(isTurnstileSiteKeyConfigured("")).toBe(false);
    expect(isTurnstileSiteKeyConfigured("your-turnstile-site-key")).toBe(false);
    expect(isTurnstileSiteKeyConfigured("mock-turnstile-key")).toBe(false);
    expect(isTurnstileSiteKeyConfigured("0x4AAAAAAA_live_key")).toBe(true);
  });

  it("rejects missing tokens when a real secret key is configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_live_secret";
    const res = await verifyTurnstileToken({ token: "" });
    expect(res.success).toBe(false);
    expect(res.error).toContain("missing");
  });

  it("returns success when Cloudflare siteverify approves the token", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_live_secret";
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    } as Response);

    const res = await verifyTurnstileToken({
      token: "cf-valid-token",
      remoteIp: "203.0.113.10",
    });
    expect(res.success).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("returns a clean timeout error when Cloudflare siteverify aborts", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_live_secret";
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    global.fetch = vi.fn().mockRejectedValue(abortErr);

    const res = await verifyTurnstileToken({ token: "cf-token" });
    expect(res.success).toBe(false);
    expect(res.error).toContain("timed out");
  });
});
