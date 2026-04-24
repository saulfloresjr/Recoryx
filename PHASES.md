# Recoryx Phases

This file compares the retrieval phases in Recoryx and what each phase adds.

## Phase 1 - Core Vector Search

What it does:

- reads notes
- chunks text
- generates embeddings
- stores vectors locally
- searches by cosine similarity

What improved:

- semantic search works at all
- queries can match meaning, not just exact words

Why it matters:

- this is the base retrieval engine
- it proves the embedding pipeline works end to end

## Phase 2 - Smart Ranking

What it does:

- keeps vector search
- adds recency scoring
- adds manual importance scoring
- combines them into one weighted vector score

Formula:

```text
vector_score = alpha * similarity + beta * recency + gamma * importance
```

What improved:

- fresher notes rank higher
- manually important notes rank higher
- results are more useful than pure semantic similarity alone

Why it matters:

- search is no longer only about meaning
- it starts to reflect what matters now

## Phase 3 - Hybrid Search

What it does:

- keeps phase 2 vector ranking
- adds keyword scoring
- blends vector and keyword results
- shows vector, keyword, and hybrid comparisons

Formula:

```text
final = lambda * vector_score + (1 - lambda) * keyword_score
```

What improved:

- exact terms are easier to find
- semantic misses are less costly
- search is more robust overall

Why it matters:

- vector search finds meaning
- keyword search finds exact words
- hybrid search gives both

## Phase 4 - ANN Retrieval

What it does:

- keeps hybrid ranking
- adds a local ANN centroid index
- uses ANN to narrow vector candidates before ranking
- adds an exact vs ANN benchmark command

Formula:

```text
retrieve candidates with ANN
then rank with the hybrid formula from phase 3
```

What improved:

- search architecture now separates retrieval from ranking
- candidate generation is no longer forced to scan every chunk
- latency and overlap can be measured directly

Why it matters:

- scale changes retrieval design
- approximate search is a practical systems tradeoff
- benchmarking makes speed vs quality visible

## Phase 5 - Two-Stage Retrieval

What it does:

- keeps ANN-backed hybrid retrieval
- takes the top retrieved candidates
- reranks them with a model-based second pass
- shows hybrid vs reranked ordering in the CLI

Formula:

```text
retrieve top N
then rerank those N with a second-stage model
```

What improved:

- final ordering is more precise than retrieval alone
- near-ties from retrieval are easier to resolve
- before/after ranking differences are visible

Why it matters:

- first-pass retrieval is fast intuition
- second-pass reranking is slower judgment
- this is a standard production retrieval pattern

## Phase 6 - Vector Graph Memory

What it does:

- keeps ANN-backed hybrid retrieval
- builds a graph over chunk relationships
- expands top retrieved seeds through graph neighbors
- adds graph proximity into ranking before reranking

Formula:

```text
vector_score = alpha * similarity + beta * recency + gamma * importance + delta * graph_proximity
```

What improved:

- related context can surface even if it was not a top direct match
- retrieval can follow structure, not just closeness in embedding space
- the system starts to behave more like memory than search

Why it matters:

- vector similarity finds nearby meaning
- graph structure finds connected meaning
- combining both makes context expansion possible

## Phase 7 - Context-Aware Assistant

What it does:

- keeps the full retrieve-expand-rerank pipeline
- indexes notes and workspace files together
- answers workflow questions with a synthesized context summary
- surfaces relevant files, notes, recent files, and connected concepts

Formula:

```text
retrieve context
then synthesize a workflow answer from the retrieved evidence
```

What improved:

- retrieval is now connected to actual project work
- the system can answer ambient workflow questions
- search output becomes closer to a product than a tool demo

Why it matters:

- context is most useful when it appears before you dig for it
- integration turns retrieval into workflow support
- this is where the system starts to feel assistive

## Phase Comparison

| Phase | Main Signal | Better At | Limitation |
|------|-------------|-----------|------------|
| 1 | Similarity | Meaning-based retrieval | Ignores freshness and importance |
| 2 | Similarity + recency + importance | Relevance ranking | Still misses exact keyword emphasis |
| 3 | Vector + keyword | Balanced retrieval | More moving parts |
| 4 | ANN candidates + hybrid ranking | Faster candidate generation | Approximation can miss some results |
| 5 | ANN + hybrid retrieve, model rerank | Better final ordering | Higher latency and API cost |
| 6 | Graph-expanded retrieval + rerank | Better contextual recall | More indexing and tuning complexity |
| 7 | Multi-source retrieval + assistant summary | Better workflow awareness | More orchestration and API usage |

## What Keeps Getting Better

- relevance
- explainability
- control
- robustness

## What Still Costs Time

- indexing still reprocesses all indexed notes
- ranking still happens in memory after candidate selection
- the ANN index is a simple centroid index, not a specialized backend
- reranking adds extra latency and model cost
- graph links are currently one-hop and local, not a full memory system
- context summaries are only as good as the retrieved evidence

## Short Summary

- Phase 1: make search work
- Phase 2: make search smarter
- Phase 3: make search more robust
- Phase 4: make retrieval scalable
- Phase 5: make final ranking more precise
- Phase 6: make retrieval context-aware
- Phase 7: make retrieval useful in real work

## Phase 8 - Workstream Memory

What it does:

- keeps the full retrieve-expand-rerank pipeline
- adds local git activity as workflow evidence
- surfaces branch, changed files, and recent commits
- synthesizes likely next actions and blockers
- saves context snapshots locally and can diff against the previous snapshot

Formula:

```text
retrieve context
+ local git activity
then synthesize active workstream guidance from the evidence
```

What improved:

- context reflects what changed, not only what is related
- the assistant can suggest concrete next steps
- output is closer to day-to-day working memory than passive summarization
- users can see how a workstream changed between sessions

Why it matters:

- active work is often defined by recent changes, not just relevant documents
- git is a strong local signal with low implementation overhead
- this is where the tool starts helping with continuity, not just recall
