/**
 * OpenAI embedding provider.
 *
 * Implements the EmbeddingProvider interface using the OpenAI API.
 * This is the default provider. To add a new provider (e.g., Ollama,
 * Cohere, Voyage), create a new file that implements EmbeddingProvider.
 *
 * Design decision: We use text-embedding-3-small by default because it's
 * cheap ($0.02/1M tokens), fast, and good enough for personal notes.
 * text-embedding-3-large is 2x the cost but marginal improvement for
 * this use case.
 *
 * TODO [Phase 4]: Add local embedding support (e.g., via Ollama)
 * TODO [Future]: Add embedding cache to avoid re-embedding unchanged text
 */

import OpenAI from "openai";
import type { EmbeddingProvider } from "../types/index.js";

export class OpenAIEmbedder implements EmbeddingProvider {
  name = "openai";
  model: string;
  private client: OpenAI;

  constructor(apiKey: string, model: string = "text-embedding-3-small") {
    this.model = model;
    this.client = new OpenAI({ apiKey });
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: this.model,
      input: text,
    });
    return response.data[0].embedding;
  }

  /**
   * Batch embedding — sends multiple texts in a single API call.
   *
   * The OpenAI API supports up to 2048 inputs per request.
   * For personal notes, we'll rarely hit that limit, but we batch
   * in groups of 100 to be safe and keep memory reasonable.
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    const batchSize = 100;
    const allEmbeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await this.client.embeddings.create({
        model: this.model,
        input: batch,
      });

      // OpenAI returns embeddings in the same order as inputs
      const sorted = response.data.sort((a, b) => a.index - b.index);
      allEmbeddings.push(...sorted.map((d) => d.embedding));
    }

    return allEmbeddings;
  }
}
