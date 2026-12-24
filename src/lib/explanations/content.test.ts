import { describe, expect, it, vi } from "vitest";
import { objectiveProjectionFixture } from "@/lib/gym/contest-projection.fixture";
import type { MockPaper } from "@/lib/timed-mock/paper";
import { explanationContent } from "./content.server";
import { issueGuestReviewToken, readGuestReviewToken } from "./guest-review.server";

vi.mock("server-only", () => ({}));

describe("question explanation inputs", () => {
  it("hashes the actual question and its relevant passage without sending exam attribution", () => {
    const fixture = objectiveProjectionFixture("THPT");
    const paper = fixture.timedMockPaper!.paper as MockPaper;
    const section = paper.sections.find(({ id }) => id === "field-notes")!;
    const attribution = [fixture.title, fixture.sourceName!, fixture.slug, paper.source.url];
    const get = (value = section, index = 0) => explanationContent(fixture.slug, value, index, attribution)!;
    const first = get();
    expect(first.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(get().contentHash).toBe(first.contentHash);
    expect(first.prompt).toMatchObject({ key: ["a", "b"], choices: [{ id: "a" }, { id: "b" }] });
    for (const forbidden of [...attribution, "2025–2026", "examOrigin", "tỉnh thử nghiệm"]) {
      expect(JSON.stringify(first.prompt)).not.toContain(forbidden);
    }
    const change = (changeTo: Partial<MockPaper["sections"][number]["questions"][number]>) =>
      get({ ...section, questions: [{ ...section.questions[0], ...changeTo } as typeof section.questions[number], section.questions[1]] });
    expect(change({ prompt: "Another prompt" }).contentHash).not.toBe(first.contentHash);
    expect(change({ key: "b", acceptedKeys: ["b"] }).contentHash).not.toBe(first.contentHash);
    expect(change({ choices: [{ id: "a", text: "Another choice" }, { id: "b", text: "Same ID" }] }).contentHash).not.toBe(first.contentHash);
    expect(get({ ...section, passage: section.passage + " Another sentence." }).contentHash).not.toBe(first.contentHash);
    expect(get({ ...section, subjectGroups: section.subjectGroups?.map(group => group.first === 2
      ? { ...group, passage: "Passage for a different group." } : group) }).contentHash).toBe(first.contentHash);
    expect(get({ ...section, questions: [section.questions[0], { ...section.questions[1], type: "text", variants: ["reeds"] }] }, 1).contentHash)
      .not.toBe(get(section, 1).contentHash);
  });

  it("accepts only a valid revision-bound guest receipt within its 24-hour window", () => {
    const practiceId = "a".repeat(32);
    const revision = "b".repeat(24);
    const token = issueGuestReviewToken(practiceId, revision, 1000);
    expect(readGuestReviewToken(token, 1001)).toMatchObject({ practiceId, revision });
    expect(readGuestReviewToken(token, 1000 + 24 * 60 * 60 * 1000)).toBeNull();
    const [payload, signature] = token.split(".");
    const changed = Buffer.from(JSON.stringify({ practiceId: "c".repeat(32), revision, expiresAt: 2000 })).toString("base64url");
    expect(readGuestReviewToken(changed + "." + signature, 1001)).toBeNull();
    expect(readGuestReviewToken(payload + "." + signature + ".extra", 1001)).toBeNull();
  });
});
