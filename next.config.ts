import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  serverExternalPackages: ["@electric-sql/pglite", "pdfkit"],
  outputFileTracingIncludes: {
    "/**": ["./src/db/migrations/**/*"],
  },
};

export default nextConfig;
