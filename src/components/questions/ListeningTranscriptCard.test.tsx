import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListeningTranscriptCard } from "@/components/questions/ListeningTranscriptCard";

describe("ListeningTranscriptCard", () => {
  it("renders one default-collapsed transcript disclosure with its language", () => {
    const html = renderToStaticMarkup(
      <ListeningTranscriptCard
        partLabel="Phần 1"
        languageTag="en-US"
        transcript={"First line.\nSecond line."}
      />,
    );

    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html.match(/<summary/g)).toHaveLength(1);
    expect(html.match(/Xem transcript/g)).toHaveLength(1);
    expect(html).not.toMatch(/<details[^>]*\sopen(?:=|\s|>)/);
    expect(html).toContain('lang="en-US"');
    expect(html).toContain("Phần 1");
    expect(html).toContain("First line.\nSecond line.");
    expect(html).toContain("whitespace-pre-line");
  });

  it("escapes hostile transcript and part-label markup through React interpolation", () => {
    const html = renderToStaticMarkup(
      <ListeningTranscriptCard
        partLabel={'<img src=x onerror="alert(1)">'}
        languageTag="en"
        transcript={'<script>alert("transcript")</script>\nSafe line.'}
      />,
    );

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("dangerouslySetInnerHTML");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("uses one unique native disclosure label for every card", () => {
    const html = renderToStaticMarkup(
      <div>
        <ListeningTranscriptCard
          partLabel={null}
          languageTag="en-US"
          transcript="First transcript"
        />
        <ListeningTranscriptCard
          partLabel="Phần 2"
          languageTag="en-US"
          transcript="Second transcript"
        />
      </div>,
    );
    const summaryIds = [...html.matchAll(/<summary id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    const labelledBy = [...html.matchAll(/<details aria-labelledby="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(summaryIds).toHaveLength(2);
    expect(new Set(summaryIds).size).toBe(2);
    expect(labelledBy).toEqual(summaryIds);
    expect(html.match(/Xem transcript/g)).toHaveLength(2);
  });
});
