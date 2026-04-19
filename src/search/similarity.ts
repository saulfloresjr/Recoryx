/**
 * Cosine similarity computation.
 *
 * This is the core similarity metric for vector search.
 * Cosine similarity measures the angle between two vectors,
 * ignoring magnitude. It returns a value between -1 and 1,
 * where 1 means identical direction (most similar).
 *
 * For normalized embedding vectors (which OpenAI returns),
 * cosine similarity equals the dot product. We compute the
 * full formula anyway for correctness with any provider.
 *
 * Mathematical definition:
 *   cos(θ) = (A · B) / (||A|| × ||B||)
 *
 */

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(
      `Vector dimension mismatch: ${a.length} vs ${b.length}`
    );
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}
