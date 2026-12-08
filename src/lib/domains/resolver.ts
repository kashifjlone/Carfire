const DEFAULT_ROOT_DOMAINS = [
  "carfire.com.au",
  "carfire.au",
  "carfire-australia.vercel.app",
  "localhost",
];

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "super-admin",
  "mail",
  "cdn",
  "static",
  "assets",
  "staging",
]);

export function normalizeHost(rawHost: string): string {
  return rawHost.trim().toLowerCase().replace(/:[0-9]+$/, "").replace(/\.$/, "");
}

export function isIpAddress(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/**
 * Extracts a dealership slug from a wildcard subdomain host such as
 * `peninsula.carfire.com.au` or `peninsula.localhost`.
 * Returns null for bare root domains, reserved subdomains, or custom domains.
 */
export function extractWildcardSubdomain(
  rawHost: string,
  rootDomains: string[] = DEFAULT_ROOT_DOMAINS
): string | null {
  const host = normalizeHost(rawHost);
  if (!host || isIpAddress(host)) return null;

  for (const root of rootDomains) {
    const cleanRoot = normalizeHost(root);
    if (host === cleanRoot) return null;

    const suffix = `.${cleanRoot}`;
    if (host.endsWith(suffix)) {
      const sub = host.slice(0, -suffix.length);
      if (!sub || sub.includes(".") || RESERVED_SUBDOMAINS.has(sub)) {
        return null;
      }
      return sub;
    }
  }

  return null;
}

/**
 * Returns true if the host looks like a dealer's own custom domain
 * rather than a platform root domain, wildcard subdomain, IP, or *.vercel.app preview.
 */
export function isCustomDomainHost(
  rawHost: string,
  rootDomains: string[] = DEFAULT_ROOT_DOMAINS
): boolean {
  const host = normalizeHost(rawHost);
  if (!host || isIpAddress(host)) return false;
  if (host.endsWith(".vercel.app")) return false;
  if (extractWildcardSubdomain(host, rootDomains)) return false;

  return !rootDomains.some((root) => {
    const cleanRoot = normalizeHost(root);
    return host === cleanRoot || host === `www.${cleanRoot}`;
  });
}

export interface CanonicalUrlOptions {
  slug: string;
  activeCustomDomain?: string | null;
  rootDomain?: string;
  protocol?: "https" | "http";
}

/**
 * Builds the canonical public storefront URL for a dealership,
 * preferring an active verified custom domain over `<slug>.<rootDomain>`.
 */
export function buildDealershipCanonicalUrl(options: CanonicalUrlOptions): string {
  const protocol = options.protocol || "https";
  const custom = options.activeCustomDomain ? normalizeHost(options.activeCustomDomain) : "";
  if (custom) {
    return `${protocol}://${custom}`;
  }

  const root = normalizeHost(options.rootDomain || "carfire.com.au");
  const slug = options.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!slug) {
    return `${protocol}://${root}`;
  }

  return `${protocol}://${slug}.${root}`;
}
