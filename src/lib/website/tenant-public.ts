import { createClient } from "@/lib/supabase/server";
import { fetchStorefrontBrandingByHost } from "@/lib/branding/actions";
import type { StorefrontBranding } from "@/lib/branding/schema";

export interface PublicStorefrontConfig {
  name: string;
  phone: string;
  licences: Array<{ type: string; number: string; jurisdiction: string }>;
}

export async function fetchPublicStorefrontContext(host: string): Promise<{
  config: PublicStorefrontConfig;
  branding: StorefrontBranding;
}> {
  const supabase = await createClient();
  const [{ data: configData }, branding] = await Promise.all([
    supabase.rpc("public_storefront_config", { p_host: host }),
    fetchStorefrontBrandingByHost(host),
  ]);

  const config: PublicStorefrontConfig = configData || {
    name: "Southern Auto Group",
    phone: "02 9999 8888",
    licences: [{ type: "Motor Dealer", number: "MD089123", jurisdiction: "NSW" }],
  };

  return { config, branding };
}

export interface BlogArticle {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  publishedAt: string;
  excerpt: string;
  paragraphs: string[];
}

export function getDealershipBlogArticles(dealershipName: string): BlogArticle[] {
  return [
    {
      slug: "drive-away-pricing-explained-australia",
      title: "Drive-Away Pricing Explained: No Hidden Surprises Under Australian Law",
      category: "Buying Guide",
      readTime: "4 min read",
      publishedAt: "December 2026",
      excerpt:
        "Learn why single total drive-away pricing protects Australian car buyers from unexpected stamp duty, transfer, and dealer delivery add-ons.",
      paragraphs: [
        `When shopping for a new or used vehicle in Australia, advertised prices can sometimes look confusing. Under Australian Consumer Law (ACL section 48), dealerships must display a single total price whenever a component price is shown.`,
        `At ${dealershipName}, every advertised vehicle displays the full Drive-Away Price as the headline figure. That includes stamp duty, registration transfer fees, and statutory dealer charges so you know the exact cost before stepping into the showroom.`,
        `Before signing any contract of sale, always compare drive-away figures rather than excluding-government-charges (EGC) prices so you are comparing apples with apples.`,
      ],
    },
    {
      slug: "why-ppsr-check-matters-used-cars",
      title: "Why a Verified PPSR Check Is Essential Before Buying a Used Car",
      category: "Vehicle Safety",
      readTime: "3 min read",
      publishedAt: "December 2026",
      excerpt:
        "A Personal Property Securities Register (PPSR) check confirms a vehicle has no money owing, hasn't been written off, and isn't recorded as stolen.",
      paragraphs: [
        `Buying privately without checking the Personal Property Securities Register (PPSR) can expose buyers to repossession if a previous owner still has finance owing on the car.`,
        `${dealershipName} runs PPSR checks across our inventory and includes a Digital Vehicle Passport with every published listing so you can inspect key compliance details with confidence.`,
        `Always verify the 17-character VIN on the compliance plate matches the paperwork and PPSR certificate before taking delivery.`,
      ],
    },
    {
      slug: "new-vs-used-cars-choosing-right-fit",
      title: "New vs Used Cars in Australia: Choosing the Right Fit for Your Budget",
      category: "Comparison",
      readTime: "4 min read",
      publishedAt: "November 2026",
      excerpt:
        "Compare factory warranty, depreciation, delivery lead times, and upfront value when deciding between a brand-new or pre-owned vehicle.",
      paragraphs: [
        `Deciding between a brand-new car and a quality used vehicle comes down to how long you plan to keep the car, your annual kilometres, and whether you value the latest safety tech over lower upfront depreciation.`,
        `New cars deliver full manufacturer warranties, zero previous wear, and the latest driver-assistance systems. Meanwhile, a 2-to-4-year-old used car often lets you step up to a higher trim level or larger SUV for the same budget.`,
        `Browse both our New Cars and Used Cars sections online at ${dealershipName}, or call our team to arrange back-to-back test drives.`,
      ],
    },
    {
      slug: "prepare-car-for-trade-in-valuation",
      title: "5 Quick Steps to Maximise Your Trade-In Valuation",
      category: "Trade-In Tips",
      readTime: "3 min read",
      publishedAt: "November 2026",
      excerpt:
        "Simple preparation — from service logbooks to spare keys — can noticeably lift your vehicle's trade-in offer.",
      paragraphs: [
        `Trading in your current vehicle is one of the fastest ways to lower the changeover cost on your next car without dealing with private tyre-kickers.`,
        `To get the strongest valuation at ${dealershipName}, bring your stamped service logbook, both sets of keys, current registration papers, and give the interior and exterior a quick clean before appraisal.`,
        `You can also submit an online trade-in valuation directly on any vehicle page on our website for an indicative estimate.`,
      ],
    },
  ];
}
