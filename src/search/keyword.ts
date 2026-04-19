import { analyzeQuery } from "./query.js";
import type { EmbeddedChunk } from "../types/index.js";

const BM25_K1 = 1.2;
const BM25_B = 0.75;

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function scoreDefinitionPattern(text: string, target: string | null): number {
  if (!target) return 0;

  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const strongPatterns = [
    new RegExp(`\b${escaped}\b\s*[-—:]\s*`, "i"),
    new RegExp(`\b${escaped}\b\s+(means|is|stands for)\b`, "i"),
    new RegExp(`\b${escaped}\b\s*\([^)]{0,80}\)\s*command`, "i"),
    new RegExp(`\b${escaped}\b\s*\([^)]{0,80}\)`, "i"),
    new RegExp(`\b${escaped}\b\s+command\b`, "i"),
  ];

  if (strongPatterns.some((pattern) => pattern.test(text))) {
    return 1.5;
  }

  const firstWindow = text.slice(0, 250);
  if (new RegExp(`\b${escaped}\b`, "i").test(firstWindow)) {
    return 0.2;
  }

  return 0;
}

export function scoreKeywordMatches(
  query: string,
  chunks: EmbeddedChunk[]
): Map<string, number> {
  const analysis = analyzeQuery(query);
  const queryTerms = [...new Set(analysis.contentTerms)];
  const definitionTarget = analysis.target;
  if (queryTerms.length === 0 || chunks.length === 0) {
    return new Map(chunks.map((chunk) => [chunk.id, 0]));
  }

  const chunkStats = chunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    const frequencies = new Map<string, number>();

    for (const token of tokens) {
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    }

    return {
      chunk,
      frequencies,
      length: tokens.length,
    };
  });

  const averageLength =
    chunkStats.reduce((sum, stat) => sum + stat.length, 0) / chunkStats.length || 1;

  const documentFrequency = new Map<string, number>();
  for (const term of queryTerms) {
    const matches = chunkStats.filter((stat) => stat.frequencies.has(term)).length;
    documentFrequency.set(term, matches);
  }

  const rawScores = new Map<string, number>();
  let maxScore = 0;

  for (const stat of chunkStats) {
    let score = 0;

    for (const term of queryTerms) {
      const tf = stat.frequencies.get(term) ?? 0;
      if (tf === 0) continue;

      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      const numerator = tf * (BM25_K1 + 1);
      const denominator =
        tf + BM25_K1 * (1 - BM25_B + BM25_B * (stat.length / averageLength));

      score += idf * (numerator / denominator);
    }

    score += scoreDefinitionPattern(stat.chunk.text, definitionTarget);

    rawScores.set(stat.chunk.id, score);
    maxScore = Math.max(maxScore, score);
  }

  if (maxScore === 0) {
    return new Map(chunks.map((chunk) => [chunk.id, 0]));
  }

  return new Map(
    chunks.map((chunk) => [chunk.id, (rawScores.get(chunk.id) ?? 0) / maxScore])
  );
}
