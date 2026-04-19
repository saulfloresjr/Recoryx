import OpenAI from "openai";
import type { Reranker, RerankerCandidate } from "../types/index.js";

function truncateForPrompt(text: string, maxLength: number = 700): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength)}...`;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export class OpenAIReranker implements Reranker {
  name = "openai";
  model: string;
  private client: OpenAI;

  constructor(apiKey: string, model: string = "gpt-4o-mini") {
    this.model = model;
    this.client = new OpenAI({ apiKey });
  }

  async rerank(
    query: string,
    candidates: RerankerCandidate[]
  ): Promise<Map<string, number>> {
    if (candidates.length === 0) {
      return new Map();
    }

    const response = await this.client.chat.completions.create({
      model: this.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a retrieval reranker. Score each candidate passage for how well it answers the query. Return strict JSON only. Scores must be between 0 and 1, where 1 is a perfect match. Consider exactness, topical relevance, and likely usefulness. If the query is asking for a definition or meaning, prefer passages that directly define the term over passages that merely mention or demonstrate it.",
        },
        {
          role: "user",
          content: JSON.stringify({
            query,
            candidates: candidates.map((candidate) => ({
              id: candidate.id,
              source: candidate.source,
              text: truncateForPrompt(candidate.text),
            })),
            required_output: {
              results: [
                {
                  id: "candidate id",
                  score: "number between 0 and 1",
                },
              ],
            },
          }),
        },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("OpenAI reranker returned no content.");
    }

    const parsed = JSON.parse(content) as {
      results?: Array<{ id?: string; score?: number }>;
    };

    const scores = new Map<string, number>();
    for (const candidate of candidates) {
      scores.set(candidate.id, 0);
    }

    for (const result of parsed.results ?? []) {
      if (!result.id || typeof result.score !== "number") {
        continue;
      }

      if (scores.has(result.id)) {
        scores.set(result.id, clamp01(result.score));
      }
    }

    return scores;
  }
}
