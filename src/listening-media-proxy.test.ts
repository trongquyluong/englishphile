import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const proxyFile = resolve(process.cwd(), "src/proxy.ts");
const audioPath = "/media/listening/phase2-listening-pilot-001/example-v1.mp3";

async function loadProxy() {
  // The proxy is the server boundary, not a source-tree existence guarantee.
  expect(existsSync(proxyFile), "Listening media proxy must be present").toBe(true);
  return import(/* @vite-ignore */ proxyFile) as Promise<{
    proxy: (request: NextRequest) => Response;
    config: { matcher: string[] };
  }>;
}

afterEach(() => vi.unstubAllEnvs());

describe("Listening static-media boundary", () => {
  it("intercepts only Listening media and denies it by default without caching", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "");
    const { proxy, config } = await loadProxy();
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: audioPath })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/admin/listening-review" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/media/other/example.mp3" })).toBe(false);
    const response = proxy(new NextRequest(`http://localhost${audioPath}`));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("permits media only when the learner flag is explicitly enabled", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const { proxy } = await loadProxy();
    expect(proxy(new NextRequest(`http://localhost${audioPath}`)).headers.get("x-middleware-next")).toBe("1");
  });

  it("preserves review media when the existing review flag is active in Preview, never Production", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    const { proxy } = await loadProxy();
    expect(proxy(new NextRequest(`http://localhost${audioPath}`)).headers.get("x-middleware-next")).toBe("1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(proxy(new NextRequest(`http://localhost${audioPath}`)).status).toBe(404);
  });
});
