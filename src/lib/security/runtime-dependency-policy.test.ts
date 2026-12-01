import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type LockedPackage = { version?: string };
const lock = JSON.parse(readFileSync(resolve(process.cwd(), "package-lock.json"), "utf8")) as {
  packages: Record<string, LockedPackage>;
};

function atLeast(actual: string | undefined, floor: string) {
  if (!actual || !/^\d+\.\d+\.\d+$/.test(actual)) return false;
  const current = actual.split(".").map(Number);
  const minimum = floor.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (current[i] !== minimum[i]) return current[i] > minimum[i];
  }
  return true;
}

describe("runtime dependency minimum security fixes", () => {
  it.each([
    ["next", "16.4.6"],
    ["sharp", "0.35.5"],
    ["postcss", "8.5.23"],
    ["zod", "4.6.6"],
    ["cross-spawn", "7.1.0"],
    ["source-map-js", "1.2.2"],
    ["undici", "6.29.1"],
  ])("requires a fixed root %s package", (name, minimum) => {
    expect(atLeast(lock.packages[`node_modules/${name}`]?.version, minimum)).toBe(true);
  });

  it("requires the fixed 5.x brace-expansion version at every installed location", () => {
    const versions = Object.entries(lock.packages)
      .filter(([path, entry]) => path.endsWith("/brace-expansion") && entry.version?.startsWith("5."))
      .map(([, entry]) => entry.version);
    expect(versions.length).toBeGreaterThan(0);
    expect(versions.every((version) => atLeast(version, "5.0.12"))).toBe(true);
  });
});
