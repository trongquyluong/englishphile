import type { NextConfig } from "next";

const canonicalListeningPackFiles = [
  "./content-packs/phase2-listening-pilot-001/manifest.json",
  "./content-packs/phase2-listening-pilot-001/01-listening-mcq.json",
  "./content-packs/phase2-listening-pilot-001/02-listening-short-answer.json",
];

// Next streams inline bootstrapping scripts, and both the theme and exercise
// controls use inline code or styles. Measure the policy on Preview first.
const previewContentSecurityPolicy = [
  "default-src 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
].join("; ");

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
    // Keep an origin-only referrer on pages with native form submissions.
    // An explicit no-referrer policy can make the browser send Origin: null.
    const privatePageHeaders = [
      { key: "Cache-Control", value: "no-store, max-age=0" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    const sensitiveAuthHeaders = [
      ...privatePageHeaders,
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          ...(process.env.VERCEL_ENV === "preview" ? [
            { key: "Content-Security-Policy-Report-Only", value: previewContentSecurityPolicy },
          ] : []),
        ],
      },
      ...(process.env.VERCEL_ENV !== "production" ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }] : []),
      ...[
        "/dashboard/:path*", "/profile/:path*", "/notifications/:path*",
        "/analytics/:path*", "/wrong-questions/:path*", "/mistakes/:path*", "/api/mistakes/:path*", "/recommendations/:path*",
        "/diagnostic/:path*", "/practice/:path*", "/admin/:path*", "/api/admin/:path*",
        "/gym/writing/history", "/contests/:slug/start", "/contests/:slug/result", "/contests/:slug/mock",
      ].map(source => ({ source, headers: privatePageHeaders })),
      ...[
        { source: "/problems/:slug", key: "submission" },
        { source: "/gym/writing/grader", key: "writingSubmission" },
      ].map(({ source, key }) => ({
        source, has: [{ type: "query" as const, key }], headers: privatePageHeaders,
      })),
      { source: "/auth/:path*", headers: sensitiveAuthHeaders },
      {
        source: "/auth/sign-in",
        headers: [...privatePageHeaders, { key: "Referrer-Policy", value: "strict-origin" }],
      },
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
