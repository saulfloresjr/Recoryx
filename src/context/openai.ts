import OpenAI from "openai";
import type { SearchResult } from "../types/index.js";

export interface ContextSummary {
  answer: string;
  nextActions: string[];
  blockers: string[];
  changedFiles: string[];
  recentCommits: string[];
  branchName: string | null;
  relevantFiles: string[];
  relevantNotes: string[];
  recentFiles: string[];
  connectedConcepts: string[];
}

interface SummarizeContextInput {
  query: string;
  branchName: string | null;
  changedFiles: string[];
  recentCommits: string[];
  results: SearchResult[];
  recentFiles: string[];
  connectedConcepts: string[];
}

function truncate(text: string, maxLength: number = 500): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}...`;
}

export class OpenAIContextAssistant {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async summarize(input: SummarizeContextInput): Promise<ContextSummary> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a context-aware workflow assistant. Use only the supplied retrieval and git evidence. Return strict JSON with keys: answer, nextActions, blockers, changedFiles, recentCommits, branchName, relevantFiles, relevantNotes, recentFiles, connectedConcepts. Keep the answer concise, concrete, and grounded in the evidence.",
        },
        {
          role: "user",
          content: JSON.stringify({
            query: input.query,
            branchName: input.branchName,
            changedFiles: input.changedFiles,
            recentCommits: input.recentCommits,
            recentFiles: input.recentFiles,
            connectedConcepts: input.connectedConcepts,
            retrieved: input.results.map((result) => ({
              source: result.chunk.source,
              sourceType: result.chunk.sourceType,
              modifiedAt: result.chunk.modifiedAt,
              finalScore: result.finalScore,
              snippet: truncate(result.chunk.text),
            })),
          }),
        },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("Context assistant returned no content.");
    }

    const parsed = JSON.parse(content) as Partial<ContextSummary>;

    return {
      answer: parsed.answer ?? "No summary available.",
      nextActions: Array.isArray(parsed.nextActions) ? parsed.nextActions : [],
      blockers: Array.isArray(parsed.blockers) ? parsed.blockers : [],
      changedFiles: Array.isArray(parsed.changedFiles) ? parsed.changedFiles : [],
      recentCommits: Array.isArray(parsed.recentCommits) ? parsed.recentCommits : [],
      branchName: typeof parsed.branchName === "string" ? parsed.branchName : null,
      relevantFiles: Array.isArray(parsed.relevantFiles) ? parsed.relevantFiles : [],
      relevantNotes: Array.isArray(parsed.relevantNotes) ? parsed.relevantNotes : [],
      recentFiles: Array.isArray(parsed.recentFiles) ? parsed.recentFiles : [],
      connectedConcepts: Array.isArray(parsed.connectedConcepts)
        ? parsed.connectedConcepts
        : [],
    };
  }
}
