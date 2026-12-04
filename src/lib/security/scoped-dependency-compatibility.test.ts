import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const projectRequire = createRequire(import.meta.url);
const prismaRequire = createRequire(projectRequire.resolve("@prisma/config"));
const oidcRequire = createRequire(projectRequire.resolve("@vercel/oidc"));
const configRequire = createRequire(oidcRequire.resolve("@vercel/cli-config"));

describe("scoped dependency security and compatibility", () => {
  it("validates Effect template literals without catastrophic backtracking", () => {
    const script = `const schema = require(${JSON.stringify(prismaRequire.resolve("effect/Schema"))});
      const check = schema.is(schema.TemplateLiteral(schema.String, ':', schema.String, ':', schema.String, 'X'));
      if (!check('a:b:cX') || check(':'.repeat(5000))) process.exit(1);`;
    expect(() => execFileSync(process.execPath, ["-e", script], { timeout: 3000, stdio: "ignore" })).not.toThrow();
  });

  it("caps validation issues for oversized malformed Zod arrays", () => {
    const zod = configRequire("zod") as typeof import("zod");
    const result = zod.array(zod.number()).max(10).safeParse(Array(50_000).fill("invalid"));
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.length).toBeLessThanOrEqual(10);
  });

  it("keeps Vercel configuration validation compatible", () => {
    const cli = configRequire("@vercel/cli-config");
    expect(cli.parseGlobalConfig({ telemetry: { enabled: false } }).telemetry.enabled).toBe(false);
    expect(cli.parseAuthConfig({ skipWrite: true }).skipWrite).toBe(true);
    expect(() => cli.globalConfigSchema.parse({ credStorage: "unsupported" })).toThrow();
  });

  it("keeps Prisma configuration construction compatible", () => {
    const config = prismaRequire("@prisma/config");
    expect(config.defaultTestConfig()).toBeDefined();
    expect(config.defineConfig({ schema: "prisma/schema.prisma" })).toBeDefined();
  });
});
