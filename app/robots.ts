import type { MetadataRoute } from "next";

/**
 * The validation and benchmark routes are developer tooling: they download the
 * detection model and render diagnostics, so keep crawlers out of them. They
 * also carry `noindex` metadata of their own.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/accuracy", "/test-astronomy", "/test-horizon"],
      },
    ],
  };
}
