import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/onboarding", "/approve", "/login", "/signup"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
