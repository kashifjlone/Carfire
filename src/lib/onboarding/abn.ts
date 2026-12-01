const ABN_WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19] as const;

const RESERVED_SUBDOMAINS = new Set([
  "app",
  "api",
  "admin",
  "auth",
  "www",
  "root",
  "mail",
  "smtp",
  "ftp",
  "ns1",
  "ns2",
  "cname",
  "staging",
  "preview",
  "cdn",
  "static",
]);

/**
 * Strips whitespace/hyphens and formats a valid 11-digit ABN as `XX XXX XXX XXX`.
 */
export function cleanAbn(rawAbn: string): string {
  return rawAbn.replace(/[\s-]/g, "").trim();
}

export function formatAbn(rawAbn: string): string {
  const digits = cleanAbn(rawAbn);
  if (digits.length !== 11) return rawAbn.trim();
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 11)}`;
}

/**
 * Validates an Australian Business Number (ABN) using the official ATO modulus-89 checksum.
 */
export function isValidAustralianAbn(rawAbn: string): boolean {
  const digits = cleanAbn(rawAbn);
  if (!/^\d{11}$/.test(digits)) return false;

  const nums = digits.split("").map((d) => Number(d));
  // Step 1: Subtract 1 from the first (leftmost) digit
  nums[0] -= 1;

  // Step 2: Multiply each digit by its ATO weight and sum
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    sum += nums[i] * ABN_WEIGHTS[i];
  }

  // Step 3: Valid iff divisible by 89
  return sum % 89 === 0;
}

/**
 * Normalises a dealership name or input into a valid DNS subdomain slug.
 */
export function normaliseSubdomainSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function isReservedSubdomain(slug: string): boolean {
  return RESERVED_SUBDOMAINS.has(slug.trim().toLowerCase());
}
