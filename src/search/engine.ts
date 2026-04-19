/**
 * Search engine — the core retrieval pipeline.
 *
 * Given a query string, this module:
 * 1. Scores a candidate set using vector, keyword, and graph signals
 * 3. Returns the top K results sorted by hybrid score
 *
 * This ranker is agnostic about candidate generation. It can score the
 * full corpus (exact search) or a reduced candidate set from the ANN
 * index, with or without graph expansion. That separation keeps ranking
 * logic stable across retrieval modes.
 *
 * TODO [Future]: Add activity and reuse signals to belief decay
 */

import { cosineSimilarity } from "./similarity.js";
import { scoreKeywordMatches } from "./keyword.js";
import type {
  EmbeddedChunk,
  EmbeddingProvider,
  SearchMetadata,
  SearchResponse,
  SearchResult,
} from "../types/index.js";

interface RankingOptions {
  alpha: number;
  beta: number;
  gamma: number;
  delta: number;
  recencyHalfLifeDays: number;
  hybridLambda: number;
}

function emptyResponse(metadata: SearchMetadata): SearchResponse {
  return {
    results: [],
    comparison: {
      vector: [],
      keyword: [],
      hybrid: [],
      graph: [],
      reranked: [],
    },
    metadata,
  };
}

function getRecencyScore(modifiedAt: string, halfLifeDays: number): number {
  const modifiedAtMs = new Date(modifiedAt).getTime();
  if (!Number.isFinite(modifiedAtMs)) {
    return 0;
  }

  const ageMs = Math.max(0, Date.now() - modifiedAtMs);
  const halfLifeMs = halfLifeDays * 24 * 60 * 60 * 1000;

  return Math.pow(0.5, ageMs / halfLifeMs);
}

export async function search(
  query: string,
  chunks: EmbeddedChunk[],
  embedder: EmbeddingProvider,
  topK: number = 5,
  ranking: RankingOptions
): Promise<SearchResponse> {
  const queryEmbedding = await embedder.embed(query);

  return searchWithEmbedding(query, queryEmbedding, chunks, topK, ranking, {
    mode: "exact",
    candidateCount: chunks.length,
    totalChunks: chunks.length,
    graphApplied: false,
    graphSeedCount: 0,
    graphExpandedCount: 0,
    rerankApplied: false,
    rerankModel: null,
    rerankCandidateCount: 0,
  });
}

export function searchWithEmbedding(
  query: string,
  queryEmbedding: number[],
  chunks: EmbeddedChunk[],
  topK: number,
  ranking: RankingOptions,
  metadata: SearchMetadata,
  graphProximity: Map<string, number> = new Map()
): SearchResponse {
  if (chunks.length === 0) {
    return emptyResponse(metadata);
  }

  const totalWeight =
    ranking.alpha + ranking.beta + ranking.gamma + ranking.delta;
  const similarityWeight = ranking.alpha / totalWeight;
  const recencyWeight = ranking.beta / totalWeight;
  const importanceWeight = ranking.gamma / totalWeight;
  const graphWeight = ranking.delta / totalWeight;
  const keywordScores = scoreKeywordMatches(query, chunks);

  // Score all chunks
  const scored: SearchResult[] = chunks.map((chunk) => {
    const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
    const recency = getRecencyScore(chunk.modifiedAt, ranking.recencyHalfLifeDays);
    const importance = chunk.importance;
    const graphProximityScore = graphProximity.get(chunk.id) ?? 0;
    const similarityContribution = similarity * similarityWeight;
    const recencyContribution = recency * recencyWeight;
    const importanceContribution = importance * importanceWeight;
    const graphContribution = graphProximityScore * graphWeight;
    const vectorScore =
      similarityContribution +
      recencyContribution +
      importanceContribution +
      graphContribution;
    const keywordScore = keywordScores.get(chunk.id) ?? 0;
    const vectorContribution = vectorScore * ranking.hybridLambda;
    const keywordContribution = keywordScore * (1 - ranking.hybridLambda);

    return {
      chunk,
      similarity,
      recency,
      importance,
      vectorScore,
      keywordScore,
      graphProximity: graphProximityScore,
      score: vectorContribution + keywordContribution,
      rerankScore: null,
      finalScore: vectorContribution + keywordContribution,
      similarityContribution,
      recencyContribution,
      importanceContribution,
      graphContribution,
      vectorContribution,
      keywordContribution,
    };
  });

  const hybrid = [...scored].sort((a, b) => b.score - a.score).slice(0, topK);
  const vector = [...scored]
    .sort((a, b) => b.vectorScore - a.vectorScore)
    .slice(0, topK);
  const keyword = [...scored]
    .sort((a, b) => b.keywordScore - a.keywordScore)
    .slice(0, topK);

  return {
    results: hybrid,
    comparison: {
      hybrid,
      vector,
      keyword,
      graph: hybrid,
      reranked: hybrid,
    },
    metadata,
  };
}
