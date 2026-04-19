/**
 * Simple deterministic hashing for chunk IDs.
 *
 * Uses Node's built-in crypto — no external dependencies needed.
 * The hash is based on source path + chunk index, so re-indexing
 * the same file produces the same chunk IDs (enabling future
 * incremental updates).
 */

import { createHash } from "node:crypto";

export function chunkId(source: string, chunkIndex: number): string {
  const input = `${source}::${chunkIndex}`;
  return createHash("sha256").update(input).digest("hex").slice(0, 16);
}
