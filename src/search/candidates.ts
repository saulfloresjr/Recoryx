import { selectAnnCandidates } from "./ann.js";
import { scoreKeywordMatches } from "./keyword.js";
import type { AnnIndex, EmbeddedChunk } from "../types/index.js";

interface CandidateSelection {
  mode: "exact" | "ann";
  chunks: EmbeddedChunk[];
}

export function selectSearchCandidates(
  query: string,
  queryEmbedding: number[],
  chunks: EmbeddedChunk[],
  annIndex: AnnIndex | null,
  topK: number,
  probeCount: number
): CandidateSelection {
  if (
    !annIndex ||
    annIndex.chunkCount !== chunks.length ||
    annIndex.dimensions !== queryEmbedding.length
  ) {
    return {
      mode: "exact",
      chunks,
    };
  }

  const annCandidates = selectAnnCandidates(
    queryEmbedding,
    chunks,
    annIndex,
    probeCount,
    Math.max(topK, probeCount)
  );

  const keywordScores = scoreKeywordMatches(query, chunks);
  const keywordCandidates = [...chunks]
    .map((chunk) => ({
      chunk,
      score: keywordScores.get(chunk.id) ?? 0,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(topK * 3, 10))
    .map((entry) => entry.chunk);

  const candidateMap = new Map<string, EmbeddedChunk>();
  for (const chunk of annCandidates) {
    candidateMap.set(chunk.id, chunk);
  }

  for (const chunk of keywordCandidates) {
    candidateMap.set(chunk.id, chunk);
  }

  if (candidateMap.size === 0) {
    return {
      mode: "exact",
      chunks,
    };
  }

  return {
    mode: "ann",
    chunks: [...candidateMap.values()],
  };
}
