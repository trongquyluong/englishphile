import { scryptSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { trustedAuthSource } from "@/lib/auth/request-context";
import { hashPasswordAsync, verifyLoginPasswordAsync, withPasswordWorkSlot } from "@/lib/auth/password";

describe("authentication source and password work", () => {
  it("ignores unverified forwarding headers and normalizes Vercel IPv6 source prefixes", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "2001:db8:1111:2222:3333::1",
      "x-forwarded-for": "192.0.2.15",
      "x-real-ip": "192.0.2.3",
      "user-agent": "untrusted",
    });
    expect(trustedAuthSource(headers, false)).toBe("unknown-source");
    expect(trustedAuthSource(headers, true)).toBe("ip6:2001:db8:1111:2222");
    headers.set("x-vercel-forwarded-for", "2001:0DB8:1111:2222:abcd::2");
    expect(trustedAuthSource(headers, true)).toBe("ip6:2001:db8:1111:2222");
    headers.set("x-vercel-forwarded-for", "192.0.2.1, 192.0.2.2");
    expect(trustedAuthSource(headers, true)).toBe("unknown-source");
  });

  it("checks existing and new scrypt hashes and preserves dummy behavior", async () => {
    const password = "SyntheticPassword!";
    const salt = "11223344556677881122334455667788";
    const historical = "scrypt$" + salt + "$" + scryptSync(password, salt, 64).toString("hex");
    expect(await verifyLoginPasswordAsync(password, historical)).toBe(true);
    const legacySalt = "synthetic-legacy-salt";
    const legacy = "scrypt$" + legacySalt + "$" + scryptSync(password, legacySalt, 64).toString("hex");
    expect(await verifyLoginPasswordAsync(password, legacy)).toBe(true);
    expect(await verifyLoginPasswordAsync("incorrect", historical)).toBe(false);
    expect(await verifyLoginPasswordAsync(password, null)).toBe(false);
    expect(await verifyLoginPasswordAsync(password, await hashPasswordAsync(password))).toBe(true);
  });

  it("does not start or queue work after the local password pool fills", async () => {
    let finish!: (value: string) => void;
    const done = new Promise<string>((resolve) => { finish = resolve; });
    const active = Array.from({ length: 4 }, () => withPasswordWorkSlot(() => done));
    const rejectedWork = vi.fn();
    expect(await withPasswordWorkSlot(rejectedWork)).toBeNull();
    expect(rejectedWork).not.toHaveBeenCalled();
    finish("complete");
    await expect(Promise.all(active)).resolves.toEqual(Array(4).fill("complete"));
    await expect(withPasswordWorkSlot(async () => "next")).resolves.toBe("next");
  });
});
