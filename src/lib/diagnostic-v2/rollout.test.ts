import { describe, expect, it } from "vitest";
import { diagnosticV2Enabled, pilotLearnerAllowed } from "./feature";
import { overallLabel, resultLabel } from "./view";

describe("Diagnostic V2 rollout", () => {
  const production = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    DIAGNOSTIC_V2_PILOT_ENABLED: "1",
    DIAGNOSTIC_V2_ROLLOUT: "cohort",
    DIAGNOSTIC_V2_LEARNER_IDS: " learner-a , learner-b ",
  } as const;

  it("requires explicit Production mode, a learner in the cohort, and an active kill switch", () => {
    expect(pilotLearnerAllowed("learner-b", production)).toBe(true);
    expect(pilotLearnerAllowed("outsider", production)).toBe(false);
    expect(diagnosticV2Enabled({ ...production, DIAGNOSTIC_V2_ROLLOUT: "public" })).toBe(false);
    expect(diagnosticV2Enabled({ ...production, DIAGNOSTIC_V2_LEARNER_IDS: " , " })).toBe(false);
    expect(pilotLearnerAllowed("learner-b", { ...production, DIAGNOSTIC_V2_PILOT_ENABLED: "0" })).toBe(false);
  });

  it("shows each estimate while Overall is pending and withholds an uncalibrated Overall", () => {
    const estimate = { enabled: true, status: "ESTIMATE" as const };
    const waiting = { enabled: true, status: "PENDING" as const };
    expect(resultLabel("ESTIMATE", { status: "ESTIMATE", reason: "boundary", low: "B1", high: "B2" })).toBe("Ước lượng B1–B2");
    expect(resultLabel("ESTIMATE", { status: "ESTIMATE", reason: "objective", low: "B2" })).toBe("Ước lượng B2");
    expect(overallLabel([estimate, waiting, estimate, waiting])).toBe("Chờ kết quả đủ 4 kỹ năng");
    expect(overallLabel([estimate, estimate, estimate, estimate])).toBe("Chưa đủ dữ liệu để xếp mức chung");
    expect(overallLabel([{ enabled: false }, waiting, estimate, waiting])).toBe("Chưa đủ dữ liệu để xếp mức chung");
    expect(overallLabel([estimate, { enabled: true, status: "SKIPPED" }, estimate, waiting])).toBe("Chưa đủ dữ liệu để xếp mức chung");
  });
});
