/**
 * Core types for the Recoryx vector search engine.
 *
 * Design decision: All types are plain interfaces, not classes.
 * This keeps serialization trivial (JSON.stringify/parse) and avoids
 * coupling data shape to behavior. Behavior lives in the modules
 * that operate on these types.
 */

// ─── Document & Chunk ────────────────────────────────────────────

export type CorpusName = "core" | "project";
export type CorpusSelection = CorpusName | "all";

/** A raw document before chunking */
export interface Document {
  /** Absolute or relative path to the source file */
  filePath: string;
  /** Full text content of the file */
  content: string;
  /** File modification timestamp (ISO 8601) */
  modifiedAt: string;
  /** Tags extracted from frontmatter or filename, if any */
  tags: string[];
  /** Manual importance weight normalized to 0..1 */
  importance: number;
  /** Optional manual links to related source files */
  relatedSources: string[];
  /** Which source collection this document came from */
  sourceType: "note" | "workspace";
  /** Which corpus this document belongs to */
  corpus: CorpusName;
}

/** A chunk is the atomic searchable unit */
export interface Chunk {
  /** Unique identifier: hash of source + position */
  id: string;
  /** The text content of this chunk */
  text: string;
  /** Source file path */
  source: string;
  /** Zero-based index of this chunk within the source document */
  chunkIndex: number;
  /** Total number of chunks from the source document */
  totalChunks: number;
  /** File modification timestamp (ISO 8601) */
  modifiedAt: string;
  /** Tags inherited from the source document */
  tags: string[];
  /** Manual importance weight normalized to 0..1 */
  importance: number;
  /** Optional manual links inherited from the source document */
  relatedSources: string[];
  /** Which source collection this chunk came from */
  sourceType: "note" | "workspace";
  /** Which corpus this chunk belongs to */
  corpus: CorpusName;
}

// ─── Embeddings ──────────────────────────────────────────────────

/** A chunk with its embedding vector attached */
export interface EmbeddedChunk extends Chunk {
  /** The embedding vector (array of floats) */
  embedding: number[];
  /** The model used to generate this embedding */
  model: string;
  /** When the embedding was generated (ISO 8601) */
  embeddedAt: string;
}

/**
 * Pluggable embedding provider interface.
 *
 * Architecture note: This abstraction exists so you can swap OpenAI
 * for local models (e.g., sentence-transformers via Ollama) or other
 * providers (Cohere, Voyage) without changing any retrieval logic.
 *
 * TODO [Phase 4]: Add batch embedding with rate limiting
 * TODO [Future]: Add caching layer to avoid re-embedding unchanged chunks
 */
export interface EmbeddingProvider {
  /** Human-readable name of the provider */
  name: string;
  /** Model identifier */
  model: string;
  /** Embed a single text string */
  embed(text: string): Promise<number[]>;
  /** Embed multiple texts in a batch */
  embedBatch(texts: string[]): Promise<number[][]>;
}

// ─── Search ──────────────────────────────────────────────────────

/** A search result with similarity score and metadata */
export interface SearchResult {
  /** The matched chunk */
  chunk: EmbeddedChunk;
  /** Cosine similarity score (0 to 1, higher = more similar) */
  similarity: number;
  /** Recency score after time decay (0 to 1, higher = fresher) */
  recency: number;
  /** Manual importance weight (0 to 1, higher = more important) */
  importance: number;
  /** Phase-two vector ranking score before keyword blending */
  vectorScore: number;
  /** Keyword relevance score after BM25-style normalization */
  keywordScore: number;
  /** Composite hybrid ranking score after vector + keyword blending */
  score: number;
  /** Graph proximity score after neighbor expansion */
  graphProximity: number;
  /** Model-based rerank score for second-stage ordering */
  rerankScore: number | null;
  /** Final score after any reranking step */
  finalScore: number;
  /** Weighted contribution of the similarity term */
  similarityContribution: number;
  /** Weighted contribution of the recency term */
  recencyContribution: number;
  /** Weighted contribution of the importance term */
  importanceContribution: number;
  /** Weighted contribution of the graph proximity term */
  graphContribution: number;
  /** Weighted contribution of the vector ranking term */
  vectorContribution: number;
  /** Weighted contribution of the keyword ranking term */
  keywordContribution: number;
}

export interface SearchComparison {
  /** Top results when sorted by vector score only */
  vector: SearchResult[];
  /** Top results when sorted by keyword score only */
  keyword: SearchResult[];
  /** Top results when sorted by hybrid score */
  hybrid: SearchResult[];
  /** Top results after graph expansion and graph-aware ranking */
  graph: SearchResult[];
  /** Top results after second-stage reranking */
  reranked: SearchResult[];
}

export interface SearchMetadata {
  /** Search execution strategy */
  mode: "exact" | "ann";
  /** Number of chunks considered during ranking */
  candidateCount: number;
  /** Total chunks available in the store */
  totalChunks: number;
  /** Whether graph expansion was applied */
  graphApplied: boolean;
  /** Number of seed results used for graph expansion */
  graphSeedCount: number;
  /** Number of graph-expanded candidates added */
  graphExpandedCount: number;
  /** Whether second-stage reranking was applied */
  rerankApplied: boolean;
  /** Reranker model name, if reranking was applied */
  rerankModel: string | null;
  /** Number of retrieved candidates sent to the reranker */
  rerankCandidateCount: number;
}

export interface SearchResponse {
  /** Final hybrid-ranked results */
  results: SearchResult[];
  /** Side-by-side comparison buckets */
  comparison: SearchComparison;
  /** Execution metadata for display and benchmarking */
  metadata: SearchMetadata;
}

export interface RerankerCandidate {
  /** Candidate identifier */
  id: string;
  /** Source path for model context */
  source: string;
  /** Candidate text for reranking */
  text: string;
}

export interface Reranker {
  /** Human-readable provider name */
  name: string;
  /** Model identifier */
  model: string;
  /** Return normalized rerank scores by candidate id */
  rerank(query: string, candidates: RerankerCandidate[]): Promise<Map<string, number>>;
}

export interface AnnIndex {
  /** Schema version for ANN index evolution */
  version: number;
  /** When the ANN index was built */
  builtAt: string;
  /** Total chunks indexed */
  chunkCount: number;
  /** Vector dimensionality */
  dimensions: number;
  /** Number of centroids in the coarse index */
  centroidCount: number;
  /** Stored centroid vectors */
  centroids: number[][];
  /** Chunk ids assigned to each centroid */
  assignments: string[][];
}

export interface GraphEdge {
  /** Neighbor chunk id */
  targetId: string;
  /** Edge strength normalized to 0..1 */
  weight: number;
  /** Relationship type */
  type: "context" | "similarity" | "manual";
}

export interface GraphIndex {
  /** Schema version for graph evolution */
  version: number;
  /** When the graph was built */
  builtAt: string;
  /** Total nodes in the graph */
  nodeCount: number;
  /** Total directed edges in the graph */
  edgeCount: number;
  /** Adjacency list by chunk id */
  adjacency: Record<string, GraphEdge[]>;
}

export interface GitContext {
  /** Current branch name, if the workspace is a git repository */
  branchName: string | null;
  /** Changed tracked and untracked file paths from git status */
  changedFiles: string[];
  /** Recent commit summaries from the local repository */
  recentCommits: string[];
}

// ─── Store ───────────────────────────────────────────────────────

/** The persisted vector store shape */
export interface VectorStore {
  /** Schema version for future migrations */
  version: number;
  /** When the store was last updated */
  updatedAt: string;
  /** Total number of chunks in the store */
  chunkCount: number;
  /** All embedded chunks */
  chunks: EmbeddedChunk[];
}

// ─── Config ──────────────────────────────────────────────────────

/** Runtime configuration */
export interface RecoryxConfig {
  /** OpenAI API key */
  apiKey: string;
  /** Embedding model to use */
  embeddingModel: string;
  /** Path to the notes directory */
  notesDir: string;
  /** Path to the slower-changing core philosophy corpus */
  coreDir: string;
  /** Whether to include workspace files during indexing */
  includeWorkspace: boolean;
  /** Path to the workspace directory */
  workspaceDir: string;
  /** Path to the active project corpus */
  projectDir: string;
  /** Path to the vector store file */
  storePath: string;
  /** Path to the core corpus vector store file */
  coreStorePath: string;
  /** Path to the project corpus vector store file */
  projectStorePath: string;
  /** Number of results to return */
  topK: number;
  /** Relative weight for semantic similarity */
  alpha: number;
  /** Relative weight for recency decay */
  beta: number;
  /** Relative weight for manual importance */
  gamma: number;
  /** Relative weight for graph proximity */
  delta: number;
  /** Recency half-life in days */
  recencyHalfLifeDays: number;
  /** Blend factor between vector and keyword scores */
  hybridLambda: number;
  /** Path to the ANN index file */
  annPath: string;
  /** Path to the core ANN index file */
  coreAnnPath: string;
  /** Path to the project ANN index file */
  projectAnnPath: string;
  /** Number of centroids in the ANN index (0 = auto) */
  annCentroidCount: number;
  /** Number of centroids to probe per query */
  annProbeCount: number;
  /** Path to the graph sidecar file */
  graphPath: string;
  /** Path to the core graph sidecar file */
  coreGraphPath: string;
  /** Path to the project graph sidecar file */
  projectGraphPath: string;
  /** Number of top similarity edges per chunk */
  graphSimilarityNeighbors: number;
  /** Minimum similarity required for graph edges */
  graphSimilarityThreshold: number;
  /** Number of retrieved seeds to expand through the graph */
  graphSeedCount: number;
  /** Maximum number of neighbors to follow per seed */
  graphNeighborCount: number;
  /** Model used for context-aware assistant responses */
  assistantModel: string;
  /** Model used for LangChain agent routing */
  agentModel: string;
  /** Number of retrieved chunks passed to the assistant */
  contextTopK: number;
  /** Path to the persisted context history snapshots */
  contextHistoryPath: string;
  /** Path to persisted approval requests */
  approvalsPath: string;
  /** Path to persisted background jobs */
  jobsPath: string;
  /** Path to persisted workflow run state */
  workflowStatePath: string;
  /** Path to persisted trace events */
  tracesPath: string;
  /** Maximum number of stored context snapshots */
  contextHistoryLimit: number;
  /** Model used for second-stage reranking */
  rerankModel: string;
  /** Number of retrieved candidates to rerank */
  rerankCandidates: number;
}
