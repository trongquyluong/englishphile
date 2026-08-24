import { describe, expect, it } from "vitest";

import {
  DELIVERY_REQUIREMENTS,
  DeliveryCoverageValidationError,
  evaluateDeliveryCoverage,
  REPRESENTATIVE_DELIVERY_CELLS,
} from "@/lib/listening-review/coverage";
import type { EffectiveDeliveryCheck } from "@/lib/listening-review/types";

const completeChecks: readonly EffectiveDeliveryCheck[] = [
  { cellKey: "phase2-listening-pilot-001:voa-asset-01|LISTENING_MCQ|PRACTICE|CHROME|ANDROID|PHONE|PHYSICAL|TALKBACK", assetId: "phase2-listening-pilot-001:voa-asset-01", questionType: "LISTENING_MCQ", flow: "PRACTICE", browser: "CHROME", operatingSystem: "ANDROID", deviceClass: "PHONE", environment: "PHYSICAL", assistiveTechnology: "TALKBACK", result: "PASS", stale: false },
  { cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|DIAGNOSTIC|SAFARI|IOS|PHONE|PHYSICAL|VOICEOVER", assetId: "phase2-listening-pilot-001:voa-asset-02", questionType: "LISTENING_SHORT_ANSWER", flow: "DIAGNOSTIC", browser: "SAFARI", operatingSystem: "IOS", deviceClass: "PHONE", environment: "PHYSICAL", assistiveTechnology: "VOICEOVER", result: "PASS", stale: false },
  { cellKey: "phase2-listening-pilot-001:voa-asset-01|LISTENING_MCQ|CONTEST|FIREFOX|ANDROID|PHONE|CLOUD_DEVICE|NONE", assetId: "phase2-listening-pilot-001:voa-asset-01", questionType: "LISTENING_MCQ", flow: "CONTEST", browser: "FIREFOX", operatingSystem: "ANDROID", deviceClass: "PHONE", environment: "CLOUD_DEVICE", assistiveTechnology: "NONE", result: "PASS", stale: false },
  { cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|PRACTICE|EDGE|WINDOWS|DESKTOP|PHYSICAL|NVDA", assetId: "phase2-listening-pilot-001:voa-asset-02", questionType: "LISTENING_SHORT_ANSWER", flow: "PRACTICE", browser: "EDGE", operatingSystem: "WINDOWS", deviceClass: "DESKTOP", environment: "PHYSICAL", assistiveTechnology: "NVDA", result: "PASS", stale: false },
];

function check(overrides: Partial<EffectiveDeliveryCheck> | Record<string, unknown>): EffectiveDeliveryCheck {
  return { ...completeChecks[0], ...overrides } as EffectiveDeliveryCheck;
}

function catalogCheck(index: number): EffectiveDeliveryCheck {
  return { ...REPRESENTATIVE_DELIVERY_CELLS[index], result: "PASS", stale: false };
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

  it("covers all 19 requirements with four physically feasible representative cells", () => {
    const result = evaluateDeliveryCoverage(completeChecks);
    expect(result).toEqual({
      complete: true,
      missing: [],
      satisfied: DELIVERY_REQUIREMENTS,
    });
  });

  it.each([
    [completeChecks[0].cellKey, ["BROWSER_CHROME", "PHYSICAL_ANDROID", "AT_TALKBACK_ANDROID"]],
    [completeChecks[1].cellKey, ["FLOW_DIAGNOSTIC", "BROWSER_SAFARI", "OS_IOS", "PHYSICAL_IOS", "AT_VOICEOVER_MACOS_OR_IOS"]],
    [completeChecks[2].cellKey, ["FLOW_CONTEST", "BROWSER_FIREFOX", "CLOUD_DEVICE"]],
    [completeChecks[3].cellKey, ["BROWSER_EDGE", "AT_NVDA_WINDOWS"]],
  ] as const)("reports the exact requirement codes after removing %s", (cellKey, missing) => {
    expect(evaluateDeliveryCoverage(completeChecks.filter((value) => value.cellKey !== cellKey)).missing).toEqual(missing);
  });

  it("does not treat emulated or cloud Android/iOS checks as physical-device coverage", () => {
    for (const [android, ios] of [[catalogCheck(4), catalogCheck(5)], [catalogCheck(2), catalogCheck(6)]]) {
      expect(evaluateDeliveryCoverage([android]).satisfied).not.toContain("PHYSICAL_ANDROID");
      expect(evaluateDeliveryCoverage([ios]).satisfied).not.toContain("PHYSICAL_IOS");
    }
  });

  it.each([
    [catalogCheck(7), "AT_NVDA_WINDOWS"],
    [catalogCheck(8), "AT_TALKBACK_ANDROID"],
    [catalogCheck(9), "AT_VOICEOVER_MACOS_OR_IOS"],
  ] as const)("requires the compatible operating system for %s", (value, requirement) => {
    expect(evaluateDeliveryCoverage([value]).satisfied).not.toContain(requirement);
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

  it.each([
    ["a forged key", { ...completeChecks[0], cellKey: "forged" }],
    ["a canonical key paired with a mismatched tuple", { ...completeChecks[0], browser: "EDGE" }],
    ["an allowlisted but non-catalog tuple", {
      ...completeChecks[0],
      cellKey: "phase2-listening-pilot-001:voa-asset-01|LISTENING_MCQ|PRACTICE|CHROME|ANDROID|PHONE|EMULATED|TALKBACK",
      environment: "EMULATED",
    }],
  ] as const)("rejects %s before coverage evaluation", (_, value) => {
    expect(() => evaluateDeliveryCoverage([value])).toThrow(DeliveryCoverageValidationError);
  });

  it.each([
    {
      ...completeChecks[1],
      cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|DIAGNOSTIC|EDGE|IOS|PHONE|PHYSICAL|VOICEOVER",
      browser: "EDGE" as const,
    },
    {
      ...completeChecks[3],
      cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|PRACTICE|SAFARI|WINDOWS|DESKTOP|PHYSICAL|NVDA",
      browser: "SAFARI" as const,
    },
  ])("rejects a historical impossible delivery cell", (value) => {
    expect(() => evaluateDeliveryCoverage([value])).toThrow(DeliveryCoverageValidationError);
  });

  it("deduplicates equivalent checks and keeps output ordered when input is reversed", () => {
    const duplicated = [...completeChecks, { ...completeChecks[0] }];
    expect(evaluateDeliveryCoverage(duplicated)).toEqual(evaluateDeliveryCoverage(completeChecks));
    expect(evaluateDeliveryCoverage([...completeChecks].reverse())).toEqual(evaluateDeliveryCoverage(completeChecks));
  });
});
