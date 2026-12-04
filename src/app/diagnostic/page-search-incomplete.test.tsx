import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ incomplete: false, ready: true }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "synthetic" }) }));
vi.mock("@/app/diagnostic/actions", () => ({ startDiagnosticAction: async () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("unexpected redirect"); } }));
vi.mock("@/lib/diagnostic", () => ({
  getLatestDiagnosticAttempt: async () => null,
  hasCompletedDiagnostic: async () => false,
  isDiagnosticSelectionReady: () => mocks.ready,
  selectDiagnosticQuestions: async () => ({ searchIncomplete: mocks.incomplete }),
}));

import DiagnosticPage from "@/app/diagnostic/page";

afterEach(() => { mocks.incomplete = false; mocks.ready = true; });

describe("diagnostic bounded search disclosure", () => {
  it.each([true, false])("warns when the scan is incomplete, including when ready is %s", async (ready) => {
    mocks.incomplete = true;
    mocks.ready = ready;
    const html = renderToStaticMarkup(await DiagnosticPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("chưa kiểm tra hết");
  });

  it("does not show an incomplete-search warning after a complete scan", async () => {
    const html = renderToStaticMarkup(await DiagnosticPage({ searchParams: Promise.resolve({}) }));
    expect(html).not.toContain("chưa kiểm tra hết");
  });
});
