/**
 * Vector store — JSON-based persistence for embedded chunks.
 *
 * Design decision: JSON file storage is the simplest thing that works.
 * For hundreds to low thousands of chunks (personal notes), this is fast
 * enough. Loading the entire store into memory is fine at this scale.
 *
 * The store file lives at .recoryx/store.json by default.
 *
 * TODO [Future]: Migrate to SQLite for better querying and metadata filtering
 * TODO [Future]: Swap the centroid ANN index for a stronger backend (FAISS, hnswlib, etc.)
 * TODO [Future]: Add incremental updates (only re-embed changed files)
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { VectorStore, EmbeddedChunk } from "../types/index.js";

const CURRENT_VERSION = 4;
const DEFAULT_IMPORTANCE = 0.5;

function hydrateChunk(chunk: EmbeddedChunk): EmbeddedChunk {
  return {
    ...chunk,
    importance:
      typeof chunk.importance === "number" ? chunk.importance : DEFAULT_IMPORTANCE,
    relatedSources: Array.isArray(chunk.relatedSources) ? chunk.relatedSources : [],
    sourceType: chunk.sourceType === "workspace" ? "workspace" : "note",
    corpus:
      chunk.corpus === "project"
        ? "project"
        : chunk.sourceType === "workspace"
          ? "project"
          : "core",
  };
}

/** Create an empty store */
function emptyStore(): VectorStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    chunkCount: 0,
    chunks: [],
  };
}

/** Load the vector store from disk, or create a new one if it doesn't exist */
export async function loadStore(storePath: string): Promise<VectorStore> {
  try {
    const raw = await readFile(storePath, "utf-8");
    const store = JSON.parse(raw) as VectorStore;

    // Version check for future migrations
    if (store.version !== CURRENT_VERSION) {
      console.warn(
        `Store version mismatch (got ${store.version}, expected ${CURRENT_VERSION}). Re-index recommended.`
      );
    }

    return {
      ...store,
      chunks: store.chunks.map((chunk) => hydrateChunk(chunk)),
    };
  } catch {
    // File doesn't exist yet — that's fine
    return emptyStore();
  }
}

/** Save the vector store to disk */
export async function saveStore(
  storePath: string,
  chunks: EmbeddedChunk[]
): Promise<void> {
  const store: VectorStore = {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    chunkCount: chunks.length,
    chunks,
  };

  // Ensure the directory exists
  await mkdir(dirname(storePath), { recursive: true });
  await writeFile(storePath, JSON.stringify(store, null, 2), "utf-8");
}
