import { OpenAIEmbedder } from "../embed/index.js";
import { OpenAIReranker } from "../rerank/index.js";
import type {
  AnnIndex,
  GraphIndex,
  RecoryxConfig,
  SearchResponse,
  VectorStore,
} from "../types/index.js";
import { analyzeQuery } from "./query.js";
import { searchWithEmbedding } from "./engine.js";
import { expandGraphCandidates } from "./graph.js";
import { rerankSearchResponse } from "./rerank.js";
import { selectSearchCandidates } from "./candidates.js";

export async function runSearchPipeline(
  query: string,
  store: VectorStore,
  annIndex: AnnIndex | null,
  graphIndex: GraphIndex | null,
  config: RecoryxConfig,
  topK: number
): Promise<SearchResponse> {
  const embedder = new OpenAIEmbedder(config.apiKey, config.embeddingModel);
  const queryEmbedding = await embedder.embed(query);
  const analysis = analyzeQuery(query);
  const preferExactLookup = analysis.intent === "definition";
  const initialRetrievalCount = Math.max(topK, config.graphSeedCount);
  const rerankPoolCount = Math.max(topK, config.rerankCandidates);
  const candidates = preferExactLookup
    ? {
        mode: "exact" as const,
        chunks: store.chunks,
      }
    : selectSearchCandidates(
        query,
        queryEmbedding,
        store.chunks,
        annIndex,
        initialRetrievalCount,
        config.annProbeCount
      );
  const ranking = {
    alpha: config.alpha,
    beta: config.beta,
    gamma: config.gamma,
    delta: config.delta,
    recencyHalfLifeDays: config.recencyHalfLifeDays,
    hybridLambda: config.hybridLambda,
  };

  const initialResponse = searchWithEmbedding(
    query,
    queryEmbedding,
    candidates.chunks,
    initialRetrievalCount,
    ranking,
    {
      mode: candidates.mode,
      candidateCount: candidates.chunks.length,
      totalChunks: store.chunks.length,
      graphApplied: false,
      graphSeedCount: 0,
      graphExpandedCount: 0,
      rerankApplied: false,
      rerankModel: null,
      rerankCandidateCount: 0,
    }
  );

  const expanded = preferExactLookup
    ? {
        chunks: initialResponse.comparison.hybrid.map((result) => result.chunk),
        graphProximity: new Map<string, number>(),
        expandedCount: 0,
      }
    : expandGraphCandidates(
        initialResponse.comparison.hybrid,
        store.chunks,
        graphIndex,
        {
          seedCount: config.graphSeedCount,
          neighborCount: config.graphNeighborCount,
        }
      );

  let results = initialResponse;
  if (expanded.expandedCount > 0) {
    const graphResponse = searchWithEmbedding(
      query,
      queryEmbedding,
      expanded.chunks,
      rerankPoolCount,
      ranking,
      {
        mode: candidates.mode,
        candidateCount: expanded.chunks.length,
        totalChunks: store.chunks.length,
        graphApplied: true,
        graphSeedCount: Math.min(
          config.graphSeedCount,
          initialResponse.comparison.hybrid.length
        ),
        graphExpandedCount: expanded.expandedCount,
        rerankApplied: false,
        rerankModel: null,
        rerankCandidateCount: 0,
      },
      expanded.graphProximity
    );

    results = {
      ...graphResponse,
      comparison: {
        ...graphResponse.comparison,
        vector: initialResponse.comparison.vector,
        keyword: initialResponse.comparison.keyword,
        hybrid: initialResponse.comparison.hybrid,
        graph: graphResponse.results,
        reranked: graphResponse.results,
      },
      results: graphResponse.results,
    };
  } else {
    results = {
      ...initialResponse,
      comparison: {
        ...initialResponse.comparison,
        graph: initialResponse.comparison.hybrid,
        reranked: initialResponse.comparison.hybrid,
      },
      results: initialResponse.results.slice(0, topK),
    };
  }

  try {
    const reranker = new OpenAIReranker(config.apiKey, config.rerankModel);
    return await rerankSearchResponse(
      query,
      results,
      reranker,
      topK,
      config.rerankCandidates
    );
  } catch {
    return {
      ...results,
      results: results.comparison.graph.slice(0, topK),
    };
  }
}
