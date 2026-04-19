import type { Reranker, SearchResponse, SearchResult } from "../types/index.js";

function rankByFinalScore(a: SearchResult, b: SearchResult): number {
  return b.finalScore - a.finalScore || b.score - a.score;
}

export async function rerankSearchResponse(
  query: string,
  response: SearchResponse,
  reranker: Reranker,
  topK: number,
  rerankCandidates: number
): Promise<SearchResponse> {
  const candidatePool = response.results.slice(
    0,
    Math.max(topK, rerankCandidates)
  );

  if (candidatePool.length === 0) {
    return response;
  }

  const scores = await reranker.rerank(
    query,
    candidatePool.map((result) => ({
      id: result.chunk.id,
      source: result.chunk.source,
      text: result.chunk.text,
    }))
  );

  const reranked = candidatePool
    .map((result) => ({
      ...result,
      rerankScore: scores.get(result.chunk.id) ?? 0,
      finalScore: scores.get(result.chunk.id) ?? 0,
    }))
    .sort(rankByFinalScore);

  return {
    ...response,
    results: reranked.slice(0, topK),
    comparison: {
      ...response.comparison,
      reranked,
    },
    metadata: {
      ...response.metadata,
      rerankApplied: true,
      rerankModel: reranker.model,
      rerankCandidateCount: candidatePool.length,
    },
  };
}
