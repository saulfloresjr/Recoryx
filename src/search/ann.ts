import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { cosineSimilarity } from "./similarity.js";
import type { AnnIndex, EmbeddedChunk } from "../types/index.js";

const CURRENT_VERSION = 1;
const KMEANS_ITERATIONS = 4;

function averageEmbeddings(chunks: EmbeddedChunk[], dimensions: number): number[] {
  const centroid = new Array<number>(dimensions).fill(0);

  for (const chunk of chunks) {
    for (let i = 0; i < dimensions; i++) {
      centroid[i] += chunk.embedding[i];
    }
  }

  for (let i = 0; i < dimensions; i++) {
    centroid[i] /= chunks.length;
  }

  return centroid;
}

function resolveCentroidCount(chunkCount: number, configuredCount: number): number {
  if (chunkCount === 0) return 0;
  if (configuredCount > 0) return Math.min(configuredCount, chunkCount);

  return Math.min(chunkCount, Math.max(1, Math.round(Math.sqrt(chunkCount))));
}

function seedCentroids(chunks: EmbeddedChunk[], centroidCount: number): number[][] {
  return Array.from({ length: centroidCount }, (_, index) => {
    const chunkIndex = Math.floor((index * chunks.length) / centroidCount);
    return [...chunks[chunkIndex].embedding];
  });
}

function nearestCentroid(embedding: number[], centroids: number[][]): number {
  let bestIndex = 0;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < centroids.length; i++) {
    const score = cosineSimilarity(embedding, centroids[i]);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

export function buildAnnIndex(
  chunks: EmbeddedChunk[],
  configuredCentroidCount: number
): AnnIndex | null {
  if (chunks.length === 0) {
    return null;
  }

  const dimensions = chunks[0].embedding.length;
  const centroidCount = resolveCentroidCount(
    chunks.length,
    configuredCentroidCount
  );
  let centroids = seedCentroids(chunks, centroidCount);
  let assignments: EmbeddedChunk[][] = Array.from({ length: centroidCount }, () => []);

  for (let iteration = 0; iteration < KMEANS_ITERATIONS; iteration++) {
    assignments = Array.from({ length: centroidCount }, () => []);

    for (const chunk of chunks) {
      assignments[nearestCentroid(chunk.embedding, centroids)].push(chunk);
    }

    centroids = centroids.map((centroid, index) => {
      const members = assignments[index];
      if (members.length === 0) {
        return centroid;
      }

      return averageEmbeddings(members, dimensions);
    });
  }

  return {
    version: CURRENT_VERSION,
    builtAt: new Date().toISOString(),
    chunkCount: chunks.length,
    dimensions,
    centroidCount,
    centroids,
    assignments: assignments.map((members) => members.map((chunk) => chunk.id)),
  };
}

export async function saveAnnIndex(
  annPath: string,
  index: AnnIndex | null
): Promise<void> {
  if (!index) {
    return;
  }

  await mkdir(dirname(annPath), { recursive: true });
  await writeFile(annPath, JSON.stringify(index, null, 2), "utf-8");
}

export async function loadAnnIndex(annPath: string): Promise<AnnIndex | null> {
  try {
    const raw = await readFile(annPath, "utf-8");
    const index = JSON.parse(raw) as AnnIndex;

    if (index.version !== CURRENT_VERSION) {
      console.warn(
        `ANN index version mismatch (got ${index.version}, expected ${CURRENT_VERSION}). Re-index recommended.`
      );
    }

    return index;
  } catch {
    return null;
  }
}

export function selectAnnCandidates(
  queryEmbedding: number[],
  chunks: EmbeddedChunk[],
  index: AnnIndex,
  probeCount: number,
  minCandidates: number
): EmbeddedChunk[] {
  if (chunks.length === 0 || index.centroids.length === 0) {
    return [];
  }

  if (queryEmbedding.length !== index.dimensions) {
    return [];
  }

  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const rankedCentroids = index.centroids
    .map((centroid, centroidIndex) => ({
      centroidIndex,
      score: cosineSimilarity(queryEmbedding, centroid),
    }))
    .sort((a, b) => b.score - a.score);

  const candidateIds = new Set<string>();
  const targetCentroids = Math.min(
    rankedCentroids.length,
    Math.max(probeCount, 1)
  );

  for (let i = 0; i < rankedCentroids.length; i++) {
    const { centroidIndex } = rankedCentroids[i];

    for (const chunkId of index.assignments[centroidIndex] ?? []) {
      candidateIds.add(chunkId);
    }

    if (i + 1 >= targetCentroids && candidateIds.size >= minCandidates) {
      break;
    }
  }

  return [...candidateIds]
    .map((chunkId) => chunkById.get(chunkId))
    .filter((chunk): chunk is EmbeddedChunk => chunk !== undefined);
}
