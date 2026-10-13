import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  outputFileTracingIncludes: {
    "/admin/listening-review{,/*}": [
      "./content-packs/phase2-listening-pilot-001/manifest.json",
      "./content-packs/phase2-listening-pilot-001/01-listening-mcq.json",
      "./content-packs/phase2-listening-pilot-001/02-listening-short-answer.json",
    ],
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
