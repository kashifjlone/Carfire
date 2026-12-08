import { describe, expect, it } from "vitest";
import {
  buildDealershipCanonicalUrl,
  extractWildcardSubdomain,
  isCustomDomainHost,
} from "@/lib/domains/resolver";

describe("Tenant Wildcard Subdomain & Canonical URL Resolver", () => {
  it("extracts dealer slug from *.carfire.com.au and *.localhost", () => {
    expect(extractWildcardSubdomain("peninsula.carfire.com.au")).toBe("peninsula");
    expect(extractWildcardSubdomain("yarra.localhost:3000")).toBe("yarra");
    expect(extractWildcardSubdomain("www.carfire.com.au")).toBeNull();
    expect(extractWildcardSubdomain("admin.carfire.com.au")).toBeNull();
    expect(extractWildcardSubdomain("carfire.com.au")).toBeNull();
    expect(extractWildcardSubdomain("127.0.0.1:3000")).toBeNull();
  });

  it("distinguishes custom dealer domains from platform hosts", () => {
    expect(isCustomDomainHost("www.peninsulamotors.com.au")).toBe(true);
    expect(isCustomDomainHost("peninsulamotors.com.au")).toBe(true);
    expect(isCustomDomainHost("peninsula.carfire.com.au")).toBe(false);
    expect(isCustomDomainHost("carfire-australia.vercel.app")).toBe(false);
    expect(isCustomDomainHost("localhost:3000")).toBe(false);
  });

  it("prefers verified active custom domain over wildcard subdomain for canonical URLs", () => {
    expect(
      buildDealershipCanonicalUrl({
        slug: "peninsula",
        activeCustomDomain: "peninsulamotors.com.au",
      })
    ).toBe("https://peninsulamotors.com.au");

    expect(
      buildDealershipCanonicalUrl({
        slug: "peninsula",
        activeCustomDomain: null,
      })
    ).toBe("https://peninsula.carfire.com.au");
  });
});
