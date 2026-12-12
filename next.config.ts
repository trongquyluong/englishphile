import type { NextConfig } from "next";

const canonicalListeningPackFiles = [
  "./content-packs/phase2-listening-pilot-001/manifest.json",
  "./content-packs/phase2-listening-pilot-001/01-listening-mcq.json",
  "./content-packs/phase2-listening-pilot-001/02-listening-short-answer.json",
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs"],
  outputFileTracingIncludes: {
    "/api/admin/diagnostic-v2/listening/*": ["./src/lib/diagnostic-v2/pilot/review-audio/*.mp3"],
    "/api/diagnostic-v2/play": [
      "./src/lib/diagnostic-v2/pilot/audio/*.mp3",
      "./public/media/listening/phase2-listening-pilot-001/*.mp3",
    ],
    // The collector uses contains:true; prevent page matching inside API paths.
    "(?<!/api)/admin/listening-review{,/*}": canonicalListeningPackFiles,
    // Turbopack emits original app-entry names, including the page suffix.
    "/admin/listening-review/page": canonicalListeningPackFiles,
    "/admin/listening-review/*/page": canonicalListeningPackFiles,
    "/api/admin/listening-review/registry/*": canonicalListeningPackFiles,
  },
  // Next matches route fragments; evidence routes only use the serializer.
  outputFileTracingExcludes: {
    "/api/admin/listening-review/evidence/**": canonicalListeningPackFiles,
  },
  async headers() {
    const sensitiveAuthHeaders = [
      { key: "Cache-Control", value: "no-store, max-age=0" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      { source: "/:path*", headers: [{ key: "Referrer-Policy", value: "strict-origin" }] },
      ...(process.env.VERCEL_ENV !== "production" ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }] : []),
      { source: "/auth/:path*", headers: sensitiveAuthHeaders },
      { source: "/api/auth/:path*", headers: sensitiveAuthHeaders },
      { source: "/admin/analytics", headers: [
        ...sensitiveAuthHeaders.filter(header => header.key !== "Cache-Control"),
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
      ] },
      { source: "/contests/:slug/mock/review/:attempt", headers: sensitiveAuthHeaders },
    ];
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
