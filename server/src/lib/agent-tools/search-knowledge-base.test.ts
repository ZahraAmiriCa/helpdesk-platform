import { describe, it, expect } from "bun:test";
import {
  parseKnowledgeBase,
  searchEntries,
  searchKnowledgeBase,
  type KnowledgeBaseToolResult,
} from "./search-knowledge-base";

const FIXTURE_MARKDOWN = `
# Support Knowledge Base

## 4. Refund Policy

### Q: What is the refund policy?

- 30-day money-back guarantee.
- Full refund if requested within 30 days of purchase.

------------------------------------------------------------------------

### Q: How do I request a refund?

To request a refund, contact support within 30 days of purchase.

## 7. Technical Issues

### Q: Videos are not playing.

Try clearing your browser cache or using the latest version of Chrome.

## 10. Escalation Rules (Internal Policy)

The system must escalate to a human agent if the user threatens legal action.
`;

describe("parseKnowledgeBase", () => {
  const entries = parseKnowledgeBase(FIXTURE_MARKDOWN);

  it("creates one entry per ### sub-heading", () => {
    const refundEntries = entries.filter((e) => e.section === "4. Refund Policy");
    expect(refundEntries).toHaveLength(2);
    expect(refundEntries.map((e) => e.heading)).toEqual([
      "Q: What is the refund policy?",
      "Q: How do I request a refund?",
    ]);
  });

  it("strips horizontal rule separators from content", () => {
    const entry = entries.find((e) => e.heading === "Q: What is the refund policy?");
    expect(entry?.content).not.toMatch(/-{5,}/);
  });

  it("falls back to the section itself when there are no ### sub-headings", () => {
    const entry = entries.find((e) => e.section === "10. Escalation Rules (Internal Policy)");
    expect(entry).toBeDefined();
    expect(entry?.heading).toBe("10. Escalation Rules (Internal Policy)");
    expect(entry?.content).toMatch(/legal action/);
  });

  it("captures all sections in the fixture", () => {
    expect(entries).toHaveLength(4);
  });
});

describe("searchEntries", () => {
  const entries = parseKnowledgeBase(FIXTURE_MARKDOWN);

  it("finds the most relevant entry for a refund question", () => {
    const results = searchEntries("How do I get a refund for my course?", entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.entry.section).toBe("4. Refund Policy");
  });

  it("finds the relevant entry for a technical question", () => {
    const results = searchEntries("my videos won't play", entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.entry.heading).toMatch(/Videos are not playing/);
  });

  it("returns no results for an off-topic query", () => {
    const results = searchEntries("what is the weather today", entries);
    expect(results).toHaveLength(0);
  });

  it("respects the limit parameter", () => {
    const results = searchEntries("refund", entries, 1);
    expect(results.length).toBeLessThanOrEqual(1);
  });
});

describe("searchKnowledgeBase tool", () => {
  const callOptions = { toolCallId: "test-call", messages: [] };

  it("finds real refund policy content from knowledge-base.md", async () => {
    const result = (await searchKnowledgeBase.execute!(
      { query: "How do I request a refund?" },
      callOptions
    )) as KnowledgeBaseToolResult;
    expect(result.found).toBe(true);
    expect(result.results.some((r) => /refund/i.test(r.content))).toBe(true);
  });

  it("returns found: false for a query unrelated to the knowledge base", async () => {
    const result = (await searchKnowledgeBase.execute!(
      { query: "xyzzy quokka platypus nonsense" },
      callOptions
    )) as KnowledgeBaseToolResult;
    expect(result.found).toBe(false);
    expect(result.results).toHaveLength(0);
  });
});
