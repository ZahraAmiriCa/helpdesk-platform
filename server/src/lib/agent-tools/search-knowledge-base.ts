import fs from "fs";
import path from "path";
import { tool } from "ai";
import { z } from "zod/v4";

export interface KnowledgeBaseEntry {
  /** The nearest "## " section title, e.g. "4. Refund Policy" */
  section: string;
  /** The "### Q: ..." heading, or the section title if it has no sub-heading */
  heading: string;
  content: string;
}

export interface KnowledgeBaseSearchResult {
  entry: KnowledgeBaseEntry;
  score: number;
}

export interface KnowledgeBaseToolResult {
  found: boolean;
  results: Array<Pick<KnowledgeBaseEntry, "section" | "heading" | "content">>;
}

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "to", "of",
  "and", "or", "for", "in", "on", "at", "i", "my", "me", "you", "your",
  "it", "its", "this", "that", "with", "can", "do", "does", "did", "how",
  "what", "why", "when", "please", "hi", "hello", "thanks", "thank", "so",
  "have", "has", "had", "not", "no", "yes", "am", "up", "if", "will",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (word) => word.length > 2 && !STOP_WORDS.has(word)
  );
}

/**
 * Parses knowledge-base.md into searchable entries. One entry per "### "
 * sub-heading; for "## " sections that have no sub-headings (e.g. the
 * internal escalation policy section), the section itself becomes one entry.
 *
 * Pure function — takes raw markdown text, no file I/O — so it can be unit
 * tested against small fixture strings independent of the real file.
 */
export function parseKnowledgeBase(markdown: string): KnowledgeBaseEntry[] {
  const h2Blocks: { title: string; body: string }[] = [];
  const h2Pattern = /^##\s+(.+)$/gm;

  const matches = [...markdown.matchAll(h2Pattern)];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const title = match[1]!.trim();
    const start = match.index! + match[0].length;
    const end = i + 1 < matches.length ? matches[i + 1]!.index! : markdown.length;
    h2Blocks.push({ title, body: markdown.slice(start, end) });
  }

  const entries: KnowledgeBaseEntry[] = [];

  for (const block of h2Blocks) {
    const h3Pattern = /^###\s+(.+)$/gm;
    const h3Matches = [...block.body.matchAll(h3Pattern)];

    if (h3Matches.length === 0) {
      const content = cleanContent(block.body);
      if (content) {
        entries.push({ section: block.title, heading: block.title, content });
      }
      continue;
    }

    for (let i = 0; i < h3Matches.length; i++) {
      const match = h3Matches[i]!;
      const heading = match[1]!.trim();
      const start = match.index! + match[0].length;
      const end = i + 1 < h3Matches.length ? h3Matches[i + 1]!.index! : block.body.length;
      const content = cleanContent(block.body.slice(start, end));
      if (content) {
        entries.push({ section: block.title, heading, content });
      }
    }
  }

  return entries;
}

function cleanContent(raw: string): string {
  return raw
    .split("\n")
    .filter((line) => !/^-{5,}$/.test(line.trim()))
    .join("\n")
    .trim()
    .replace(/\n{3,}/g, "\n\n");
}

/**
 * Ranks knowledge base entries by simple keyword overlap against the query.
 * Heading matches are weighted higher than body matches. Pure function —
 * testable with a hand-built list of entries, no file I/O.
 */
export function searchEntries(
  query: string,
  entries: KnowledgeBaseEntry[],
  limit = 3
): KnowledgeBaseSearchResult[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const scored = entries.map((entry) => {
    const headingTokens = tokenize(entry.heading);
    const contentTokens = tokenize(entry.content);
    let score = 0;
    for (const token of queryTokens) {
      if (headingTokens.includes(token)) score += 3;
      if (contentTokens.includes(token)) score += 1;
    }
    return { entry, score };
  });

  return scored
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

let cachedEntries: KnowledgeBaseEntry[] | undefined;

function loadKnowledgeBaseEntries(): KnowledgeBaseEntry[] {
  if (!cachedEntries) {
    const markdown = fs.readFileSync(
      path.join(import.meta.dirname, "../../../knowledge-base.md"),
      "utf-8"
    );
    cachedEntries = parseKnowledgeBase(markdown);
  }
  return cachedEntries;
}

export const searchKnowledgeBase = tool({
  description:
    "Search the support knowledge base for information relevant to the " +
    "customer's question. Always call this before answering a general or " +
    "technical question. Only use information the search results actually " +
    "return — do not invent policy details that aren't present.",
  inputSchema: z.object({
    query: z.string().trim().min(1, "Query is required"),
  }),
  execute: async ({ query }): Promise<KnowledgeBaseToolResult> => {
    const entries = loadKnowledgeBaseEntries();
    const results = searchEntries(query, entries);

    return {
      found: results.length > 0,
      results: results.map((r) => ({
        section: r.entry.section,
        heading: r.entry.heading,
        content: r.entry.content,
      })),
    };
  },
});
