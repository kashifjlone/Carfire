import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "crypto";

const CIPHER_ALGO = "aes-256-gcm";
const OAUTH_STATE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const META_OAUTH_NONCE_COOKIE = "carfire_meta_oauth_nonce";
export const META_PENDING_PAGES_COOKIE = "carfire_meta_pending_pages";

function getMasterSecret(): string {
  return (
    process.env.SOCIAL_TOKEN_ENCRYPTION_KEY?.trim() ||
    process.env.META_APP_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "carfire-dev-social-token-secret-do-not-use-in-prod"
  );
}

function deriveAesKey(): Buffer {
  return createHash("sha256").update(getMasterSecret(), "utf8").digest();
}

/**
 * Encrypts sensitive Meta Page Access Tokens using AES-256-GCM before persisting in Postgres.
 */
export function encryptSocialToken(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER_ALGO, deriveAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${authTag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Decrypts a stored AES-256-GCM social access token. Returns null if tampered or malformed.
 */
export function decryptSocialToken(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== "string") return null;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return null;

  try {
    const iv = Buffer.from(parts[1], "base64url");
    const authTag = Buffer.from(parts[2], "base64url");
    const ciphertext = Buffer.from(parts[3], "base64url");
    const decipher = createDecipheriv(CIPHER_ALGO, deriveAesKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export interface MetaOAuthStatePayload {
  dealershipId: string;
  userId: string;
  nonce: string;
  exp: number;
}

/**
 * Signs a tamper-proof HMAC-SHA256 OAuth state token bound strictly to the authenticated
 * dealershipId, userId, and CSRF nonce.
 */
export function signMetaOAuthState(
  input: Omit<MetaOAuthStatePayload, "exp">,
  ttlMs: number = OAUTH_STATE_TTL_MS
): string {
  const payload: MetaOAuthStatePayload = {
    dealershipId: input.dealershipId,
    userId: input.userId,
    nonce: input.nonce,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getMasterSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Verifies a Meta OAuth callback state parameter using constant-time comparison.
 */
export function verifyMetaOAuthState(
  state: string | null | undefined
): MetaOAuthStatePayload | null {
  if (!state || typeof state !== "string") return null;
  const parts = state.trim().split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getMasterSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<MetaOAuthStatePayload>;

    if (
      !parsed ||
      typeof parsed.dealershipId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Date.now()) return null;

    return {
      dealershipId: parsed.dealershipId,
      userId: parsed.userId,
      nonce: parsed.nonce,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function generateOAuthNonce(): string {
  return randomBytes(16).toString("base64url");
}
