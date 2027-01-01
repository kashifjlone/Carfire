import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { fetchPublishedVehiclesByHost } from "@/lib/supabase/queries";
import { AUSTRALIAN_CITY_SEO } from "@/lib/seo/cities";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let host = "carfire-australia.vercel.app";
  try {
    const headerStore = await headers();
    host = headerStore.get("x-tenant-host") || headerStore.get("host") || host;
  } catch {
    // Fallback when invoked outside request context (e.g. unit tests)
  }

  const protocol = host.includes("localhost") ? "http" : "https";
  const baseUrl = `${protocol}://${host}`;

  const { vehicles } = await fetchPublishedVehiclesByHost(host);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/storefront`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/onboarding`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/get-quote`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/data-deletion`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    ...AUSTRALIAN_CITY_SEO.map((c) => ({
      url: `${baseUrl}/dealer-software/${c.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];

  const vehicleRoutes: MetadataRoute.Sitemap = vehicles.map((v) => ({
    url: `${baseUrl}/vehicles/${v.slug}`,
    lastModified: v.updated_at ? new Date(v.updated_at) : new Date(),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticRoutes, ...vehicleRoutes];
}
