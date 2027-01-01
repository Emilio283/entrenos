import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/api/people/photos/*": ["./private/faces/*.jpg"] },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
};

export default nextConfig;
