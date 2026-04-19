import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { cosineSimilarity } from "./similarity.js";
import type { EmbeddedChunk, GraphEdge, GraphIndex, SearchResult } from "../types/index.js";

const CURRENT_VERSION = 1;

interface GraphBuildOptions {
  similarityNeighbors: number;
  similarityThreshold: number;
}

interface GraphExpansionOptions {
  seedCount: number;
  neighborCount: number;
}

function addDirectedEdge(
  adjacency: Record<string, GraphEdge[]>,
  sourceId: string,
  edge: GraphEdge
): void {
  const existing = adjacency[sourceId] ?? [];
  const match = existing.find(
    (candidate) =>
      candidate.targetId === edge.targetId && candidate.type === edge.type
  );

  if (match) {
    match.weight = Math.max(match.weight, edge.weight);
    return;
  }

  existing.push(edge);
  adjacency[sourceId] = existing;
}

function addUndirectedEdge(
  adjacency: Record<string, GraphEdge[]>,
  a: string,
  b: string,
  weight: number,
  type: GraphEdge["type"]
): void {
  if (a === b) return;

  addDirectedEdge(adjacency, a, { targetId: b, weight, type });
  addDirectedEdge(adjacency, b, { targetId: a, weight, type });
}

export function buildGraphIndex(
  chunks: EmbeddedChunk[],
  options: GraphBuildOptions
): GraphIndex | null {
  if (chunks.length === 0) {
    return null;
  }

  const adjacency: Record<string, GraphEdge[]> = {};
  const chunksBySource = new Map<string, EmbeddedChunk[]>();

  for (const chunk of chunks) {
    const group = chunksBySource.get(chunk.source) ?? [];
    group.push(chunk);
    chunksBySource.set(chunk.source, group);
  }

  for (const sourceChunks of chunksBySource.values()) {
    sourceChunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
    for (let i = 0; i < sourceChunks.length - 1; i++) {
      addUndirectedEdge(
        adjacency,
        sourceChunks[i].id,
        sourceChunks[i + 1].id,
        0.95,
        "context"
      );
    }
  }

  for (const chunk of chunks) {
    const candidates = chunks
      .filter((candidate) => candidate.id !== chunk.id)
      .map((candidate) => ({
        candidate,
        similarity: cosineSimilarity(chunk.embedding, candidate.embedding),
      }))
      .filter((entry) => entry.similarity >= options.similarityThreshold)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, options.similarityNeighbors);

    for (const entry of candidates) {
      addUndirectedEdge(
        adjacency,
        chunk.id,
        entry.candidate.id,
        entry.similarity,
        "similarity"
      );
    }
  }

  for (const chunk of chunks) {
    for (const relatedSource of chunk.relatedSources) {
      const targets = chunksBySource.get(relatedSource);
      if (!targets || targets.length === 0) continue;

      const bestTarget = targets
        .map((target) => ({
          target,
          similarity: cosineSimilarity(chunk.embedding, target.embedding),
        }))
        .sort((a, b) => b.similarity - a.similarity)[0];

      if (!bestTarget) continue;

      addUndirectedEdge(
        adjacency,
        chunk.id,
        bestTarget.target.id,
        Math.max(0.8, bestTarget.similarity),
        "manual"
      );
    }
  }

  const dedupedAdjacency = Object.fromEntries(
    Object.entries(adjacency).map(([chunkId, edges]) => [
      chunkId,
      [...edges].sort((a, b) => b.weight - a.weight),
    ])
  );

  const edgeCount = Object.values(dedupedAdjacency).reduce(
    (sum, edges) => sum + edges.length,
    0
  );

  return {
    version: CURRENT_VERSION,
    builtAt: new Date().toISOString(),
    nodeCount: chunks.length,
    edgeCount,
    adjacency: dedupedAdjacency,
  };
}

export async function saveGraphIndex(
  graphPath: string,
  graph: GraphIndex | null
): Promise<void> {
  if (!graph) {
    return;
  }

  await mkdir(dirname(graphPath), { recursive: true });
  await writeFile(graphPath, JSON.stringify(graph, null, 2), "utf-8");
}

export async function loadGraphIndex(graphPath: string): Promise<GraphIndex | null> {
  try {
    const raw = await readFile(graphPath, "utf-8");
    const graph = JSON.parse(raw) as GraphIndex;

    if (graph.version !== CURRENT_VERSION) {
      console.warn(
        `Graph index version mismatch (got ${graph.version}, expected ${CURRENT_VERSION}). Re-index recommended.`
      );
    }

    return graph;
  } catch {
    return null;
  }
}

export function expandGraphCandidates(
  seeds: SearchResult[],
  chunks: EmbeddedChunk[],
  graph: GraphIndex | null,
  options: GraphExpansionOptions
): {
  chunks: EmbeddedChunk[];
  graphProximity: Map<string, number>;
  expandedCount: number;
} {
  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const graphProximity = new Map<string, number>();
  const expanded = new Map<string, EmbeddedChunk>();

  for (const seed of seeds) {
    expanded.set(seed.chunk.id, seed.chunk);
  }

  for (const seed of seeds.slice(0, options.seedCount)) {
    graphProximity.set(seed.chunk.id, 1);
  }

  if (!graph) {
    return {
      chunks: [...expanded.values()],
      graphProximity,
      expandedCount: 0,
    };
  }

  for (const seed of seeds.slice(0, options.seedCount)) {
    const neighbors = (graph.adjacency[seed.chunk.id] ?? []).slice(
      0,
      options.neighborCount
    );

    for (const neighbor of neighbors) {
      const chunk = chunkById.get(neighbor.targetId);
      if (!chunk) continue;

      expanded.set(chunk.id, chunk);
      const proximity = neighbor.weight * seed.score;
      graphProximity.set(
        chunk.id,
        Math.max(graphProximity.get(chunk.id) ?? 0, proximity)
      );
    }
  }

  return {
    chunks: [...expanded.values()],
    graphProximity,
    expandedCount: Math.max(0, expanded.size - seeds.length),
  };
}
