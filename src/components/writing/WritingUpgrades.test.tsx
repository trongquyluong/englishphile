// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WritingUpgradesView } from "./WritingUpgrades";

const item = { id: "draw-a-distinction", term: "draw a distinction", meaningVi: "phân biệt", ipa: null };
const suggestions = [{ text: "We can draw a distinction between the two strategies.", items: [item] }];

afterEach(() => vi.unstubAllGlobals());

describe("Writing feedback SRS action", () => {
  it("posts the catalog ID to the existing SRS queue and updates the label once", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ alreadyExisted: false }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<WritingUpgradesView upgrades={{ suggestions, savedIds: [] }} />));
    const button = container.querySelector<HTMLButtonElement>("button[aria-label]")!;
    expect(button.textContent).toBe("+ Lưu SRS");
    await act(async () => {
      button.click();
      button.click();
    });
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/vocab/srs/enqueue", expect.objectContaining({
      method: "POST", body: JSON.stringify({ vocabItemId: item.id }),
    }));
    expect(button.textContent).toBe("Đã lưu SRS");
    expect(button.disabled).toBe(true);
    await act(async () => root.unmount());
  });

  it("uses the saved status read for the signed-in learner", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<WritingUpgradesView upgrades={{ suggestions, savedIds: [item.id] }} />));
    expect(container.querySelector<HTMLButtonElement>("button[aria-label]")?.disabled).toBe(true);
    expect(container.textContent).toContain("Đã lưu SRS");
    await act(async () => root.unmount());
  });
});
