import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite loads its WebAssembly files from its own package folder.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  agentRules: false,
  // Receipts weigh up to 3 MB, and the form around them needs a little more.
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: "4mb" } },
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
    ],
  }],
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*"] },
};

export default nextConfig;
