# Recoryx Math Model

This file describes the current time-complexity model for indexing and search, plus how it changes when ANN indexing is added later.

## Symbols

- `F` = number of files
- `T` = total text size or total tokens across all files
- `C` = total number of chunks
- `d` = embedding dimension
- `K` = number of results returned

## Current Pipeline

### Indexing

Current indexing does:

1. Read files
2. Chunk text
3. Generate embeddings
4. Write `.recoryx/store.json`

Approximate cost:

```text
index_time = a + bT + cC
```

In practice, embedding dominates, so indexing grows roughly linearly with corpus size:

```text
index_time ∝ T
```

If files are roughly similar size:

```text
index_time ∝ F
```

### Search

Current search does brute-force scoring against every stored chunk:

1. Embed the query
2. Compute cosine similarity against all chunks
3. Sort all results
4. Return top `K`

Cost breakdown:

```text
score_all_chunks = O(C · d)
sort_results     = O(C log C)
```

Since `d` is fixed for a given embedding model, search is effectively:

```text
search_time = O(C log C)
```

If the sort were replaced with a top-`K` heap, it could become:

```text
O(C log K)
```

but that is not what the current code does.

## Why It Slows Down

As the dataset grows:

- indexing must process more text
- search must compare against more chunks
- full sorting must order more candidates

So the runtime grows roughly in direct proportion to the size of the indexed corpus.

## Complexity Classes

### Best

- `O(1)` if the store is empty and the code returns immediately
- for a real non-empty search, the current implementation still needs to score everything, so the practical best case is not dramatically better than average

### Good

- `O(log C)` or close to it with ANN indexes such as FAISS or HNSW, depending on the index and settings

### Current

- `O(C log C)` search
- `O(T)` indexing, dominated by embedding and corpus size

### Worst

- `O(C log C)` for current search on a non-empty store
- `O(T)` for full re-indexing
- `O(C^2)` or worse only appears if the system adds pairwise graph/relationship building without pruning

## Best vs Worst

### Best case

The best algorithmic behavior for retrieval would be sublinear search, ideally near `O(log C)`.

### Worst case

The current search is worst when the store is large, because every query must compare against every chunk and then sort the full result set.

## Re-indexing Benefit

Re-indexing is useful because it:

- captures new files
- removes deleted files
- refreshes changed content
- supports new embedding models or chunking rules

But it does not improve search speed by itself.

## Future ANN Model

With ANN indexing, search should move from brute-force comparison to approximate nearest neighbor lookup.

Expected shape:

```text
search_time ≈ O(log C)
```

or in practice, close to sublinear behavior depending on the index.

That is why ANN matters: it changes the search curve from "scan everything" to "jump near the answer."

## Short Summary

- Current indexing: roughly linear
- Current search: roughly `O(C log C)`
- Future ANN search: sublinear or near-logarithmic in practice
- Re-indexing is for correctness and freshness, not speed
