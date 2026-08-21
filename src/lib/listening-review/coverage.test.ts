import { describe, expect, it } from "vitest";

import {
  DELIVERY_REQUIREMENTS,
  DeliveryCoverageValidationError,
  evaluateDeliveryCoverage,
} from "@/lib/listening-review/coverage";
import type { EffectiveDeliveryCheck } from "@/lib/listening-review/types";

const completeChecks: readonly EffectiveDeliveryCheck[] = [
  { cellKey: "physical-android-talkback", assetId: "phase2-listening-pilot-001:voa-asset-01", questionType: "LISTENING_MCQ", flow: "PRACTICE", browser: "CHROME", operatingSystem: "ANDROID", deviceClass: "PHONE", environment: "PHYSICAL", assistiveTechnology: "TALKBACK", result: "PASS", stale: false },
  { cellKey: "physical-ios-voiceover", assetId: "phase2-listening-pilot-001:voa-asset-02", questionType: "LISTENING_SHORT_ANSWER", flow: "DIAGNOSTIC", browser: "EDGE", operatingSystem: "IOS", deviceClass: "PHONE", environment: "PHYSICAL", assistiveTechnology: "VOICEOVER", result: "PASS", stale: false },
  { cellKey: "cloud-android", assetId: "phase2-listening-pilot-001:voa-asset-01", questionType: "LISTENING_MCQ", flow: "CONTEST", browser: "FIREFOX", operatingSystem: "ANDROID", deviceClass: "PHONE", environment: "CLOUD_DEVICE", assistiveTechnology: "NONE", result: "PASS", stale: false },
  { cellKey: "physical-windows-nvda", assetId: "phase2-listening-pilot-001:voa-asset-02", questionType: "LISTENING_SHORT_ANSWER", flow: "PRACTICE", browser: "SAFARI", operatingSystem: "WINDOWS", deviceClass: "DESKTOP", environment: "PHYSICAL", assistiveTechnology: "NVDA", result: "PASS", stale: false },
];

function check(overrides: Partial<EffectiveDeliveryCheck> | Record<string, unknown>): EffectiveDeliveryCheck {
  return { ...completeChecks[0], cellKey: "adversarial", ...overrides } as EffectiveDeliveryCheck;
}

describe("Listening delivery coverage policy", () => {
  it("uses the fixed 19-code requirement order and accepts the minimal representative set", () => {
    expect(DELIVERY_REQUIREMENTS).toEqual([
      "ASSET_01", "ASSET_02", "LISTENING_MCQ", "LISTENING_SHORT_ANSWER",
      "FLOW_PRACTICE", "FLOW_DIAGNOSTIC", "FLOW_CONTEST",
      "BROWSER_CHROME", "BROWSER_EDGE", "BROWSER_FIREFOX", "BROWSER_SAFARI",
      "OS_ANDROID", "OS_IOS", "PHYSICAL_ANDROID", "PHYSICAL_IOS",
      "CLOUD_DEVICE", "AT_NVDA_WINDOWS", "AT_VOICEOVER_MACOS_OR_IOS", "AT_TALKBACK_ANDROID",
    ]);
    expect(evaluateDeliveryCoverage(completeChecks)).toEqual({
      complete: true,
      missing: [],
      satisfied: DELIVERY_REQUIREMENTS,
    });
  });

  it.each([
    ["physical-android-talkback", ["BROWSER_CHROME", "PHYSICAL_ANDROID", "AT_TALKBACK_ANDROID"]],
    ["physical-ios-voiceover", ["FLOW_DIAGNOSTIC", "BROWSER_EDGE", "OS_IOS", "PHYSICAL_IOS", "AT_VOICEOVER_MACOS_OR_IOS"]],
    ["cloud-android", ["FLOW_CONTEST", "BROWSER_FIREFOX", "CLOUD_DEVICE"]],
    ["physical-windows-nvda", ["BROWSER_SAFARI", "AT_NVDA_WINDOWS"]],
  ] as const)("reports the exact requirement codes after removing %s", (cellKey, missing) => {
    expect(evaluateDeliveryCoverage(completeChecks.filter((value) => value.cellKey !== cellKey)).missing).toEqual(missing);
  });

  it("does not treat emulated or cloud Android/iOS checks as physical-device coverage", () => {
    for (const environment of ["EMULATED", "CLOUD_DEVICE"] as const) {
      const android = evaluateDeliveryCoverage([check({ environment, operatingSystem: "ANDROID" })]);
      const ios = evaluateDeliveryCoverage([check({ environment, operatingSystem: "IOS" })]);
      expect(android.satisfied).not.toContain("PHYSICAL_ANDROID");
      expect(ios.satisfied).not.toContain("PHYSICAL_IOS");
    }
  });

  it.each([
    ["NVDA", "MACOS", "AT_NVDA_WINDOWS"],
    ["TALKBACK", "IOS", "AT_TALKBACK_ANDROID"],
    ["VOICEOVER", "WINDOWS", "AT_VOICEOVER_MACOS_OR_IOS"],
  ] as const)("requires the compatible operating system for %s", (assistiveTechnology, operatingSystem, requirement) => {
    expect(evaluateDeliveryCoverage([check({ assistiveTechnology, operatingSystem })]).satisfied).not.toContain(requirement);
  });

  it.each([
    check({ stale: true }),
    check({ result: "NEEDS_CHANGES" }),
    check({ result: "BLOCKED" }),
  ])("does not count stale or non-PASS checks", (value) => {
    expect(evaluateDeliveryCoverage([value]).satisfied).toEqual([]);
  });

  it.each([
    { browser: "OPERA" },
    { operatingSystem: "LINUX" },
    { flow: "HOMEWORK" },
  ])("rejects unknown delivery-cell values before evaluation", (overrides) => {
    expect(() => evaluateDeliveryCoverage([check(overrides) as EffectiveDeliveryCheck])).toThrow(DeliveryCoverageValidationError);
  });

  it("deduplicates equivalent checks and keeps output ordered when input is reversed", () => {
    const duplicated = [...completeChecks, { ...completeChecks[0] }];
    expect(evaluateDeliveryCoverage(duplicated)).toEqual(evaluateDeliveryCoverage(completeChecks));
    expect(evaluateDeliveryCoverage([...completeChecks].reverse())).toEqual(evaluateDeliveryCoverage(completeChecks));
  });
});
