# Recoryx

A local retrieval assistant over your notes.

**Project 7: Context-Aware Assistant** — Part of a retrieval and vector search curriculum.

Recoryx is a retrieval tool, not a chatbot. It ingests your note files, chunks them into searchable units, retrieves candidates with ANN-backed hybrid search, expands them through a local graph, reranks the best candidates, and can answer workflow questions over your indexed notes.

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env` and add your OpenAI API key:

```
OPENAI_API_KEY=sk-your-key-here
```

### 3. Add your corpora

Place slower-changing philosophy notes in `data/notes/` and keep active project files in your working project directory.

Currently supported note formats:

- `.txt`, `.md`, `.markdown`
- `.pdf`
- `.docx`
- `.html`, `.htm`
- `.epub`
- `.csv`, `.tsv`
- `.json`
- source files like `.py`, `.ts`, `.tsx`, `.js`, `.jsx`

Planned next:

- screenshots and images
- OCR extraction for low-friction capture from photos and scans

### 4. Index each corpus

```bash
npm run index -- core
npm run index -- project
```

This keeps your evergreen philosophy separate from your active project context, so you can re-index project work often without constantly rebuilding core memory.

Optional frontmatter fields:

```yaml
---
tags: [retrieval, notes]
importance: 0.9
---
```

`importance` also accepts a simple `1` to `5` priority scale.

### 5. Search

```bash
npm run search -- "how does vector search work?"
```

Or use `tsx` directly:

```bash
npx tsx src/cli/index.ts search "what is cosine similarity?"
npx tsx src/cli/index.ts search "good CLI design" --top-k 3
```

---

## Commands

| Command | Description |
|---------|-------------|
| `npm run index -- <core\|project>` | Ingest and embed one corpus |
| `npm run agent -- "<query>"` | Route a request to the right Recoryx workflow |
| `npm run approvals` | List approval requests for gated write actions |
| `npm run jobs` | List queued and completed background jobs |
| `npm run workflows` | Inspect persisted workflow runs |
| `npm run trace -- <id>` | Inspect trace events for an agent or workflow run |
| `npm run search -- "<query>"` | Search the project corpus by default |
| `npm run chunks [source]` | Print indexed chunks for auditing |
| `npm run context -- "<query>"` | Summarize current work context from the project corpus by default |
| `npm run resume` | Restore the most recent saved workstream snapshot |
| `npm run resume-workflow` | Run the LangGraph-based recovery workflow |
| `npm run tools` | List registered LangChain tools for workflows |
| `npm run benchmark -- "<query>"` | Compare exact search vs ANN search |
| `npm run clean` | Delete local stores, indexes, snapshots, jobs, and traces |
| `npm run export:oss -- --out ../recoryx-oss --force` | Export a GitHub-safe repo copy |

### CLI Options

```bash
# Index a custom core corpus directory
npx tsx src/cli/index.ts index core --dir ./my-notes

# Index a custom project corpus directory
npx tsx src/cli/index.ts index project --dir ./client-workspace

# Limit number of results
npx tsx src/cli/index.ts search "query" --top-k 3

# Let the agent route to search, context, resume, or tool help
npx tsx src/cli/index.ts agent "what was I working on?"

# Review and process approval-gated actions
npx tsx src/cli/index.ts approvals
npx tsx src/cli/index.ts approve <request-id>
npx tsx src/cli/index.ts approve <request-id> --background
npx tsx src/cli/index.ts deny <request-id>

# Inspect and run queued background jobs
npx tsx src/cli/index.ts jobs
npx tsx src/cli/index.ts run-jobs

# Inspect persisted workflow runs
npx tsx src/cli/index.ts workflows
npx tsx src/cli/index.ts workflows <workflow-id>

# Inspect agent or workflow traces
npx tsx src/cli/index.ts trace <id>

# Search across both corpora
npx tsx src/cli/index.ts search "query" --corpus all

# Print chunks, optionally filtered by source
npx tsx src/cli/index.ts chunks
npx tsx src/cli/index.ts chunks behavior.md
npx tsx src/cli/index.ts chunks behavior.md --limit 10 --text-length 300

# Resume the last saved project workstream after a restart
npx tsx src/cli/index.ts resume
npx tsx src/cli/index.ts resume --corpus all

# Run the graph-based recovery workflow
npx tsx src/cli/index.ts resume-workflow
```

### Open-Source Export

Create a stripped-down copy of the repo that is safer to publish:

```bash
npm run export:oss -- --out ../recoryx-oss --force
```

The exporter works on a copy of the repo instead of editing your working tree. By default it:

- excludes local-only paths such as `.env`, `.recoryx/`, `data/`, `dist/`, and `node_modules/`
- keeps only common public markdown files such as `README*`, `LICENSE*`, and `CHANGELOG*`
- redacts common token formats and secret-style `KEY=` / `TOKEN=` assignments inside copied text files
- reads optional overrides from `oss-export.config.json`

You can preview the result without writing files:

```bash
npm run export:oss -- --dry-run
```

If you need to strip project-specific names or internal URLs, add regex replacements to `oss-export.config.json`:

```json
{
  "replace": [
    {
      "pattern": "Acme Internal",
      "replacement": "Recoryx",
      "flags": "g"
    }
  ]
}
```

---

## Project Structure

```
src/
├── cli/              # Command-line interface
│   ├── index.ts      # Entry point (commander setup)
│   └── commands/
│       ├── chunks-cmd.ts    # Chunk inspection command
│       ├── benchmark-cmd.ts # Benchmark command
│       ├── context-cmd.ts   # Context assistant command
│       ├── index-cmd.ts   # Index command
│       └── search-cmd.ts  # Search command
├── context/          # Context assistant summarization
│   ├── openai.ts     # OpenAI context assistant
│   └── index.ts
├── ingest/           # File reading and chunking
│   ├── reader.ts     # Document reader + chunker
│   └── index.ts
├── embed/            # Embedding generation
│   ├── openai.ts     # OpenAI provider
│   └── index.ts
├── rerank/           # Second-stage reranking
│   ├── openai.ts     # OpenAI reranker
│   └── index.ts
├── search/           # Core retrieval engine
│   ├── ann.ts        # ANN centroid index build/load/search
│   ├── candidates.ts # Candidate selection for exact vs ANN
│   ├── graph.ts      # Graph build/load/expand helpers
│   ├── similarity.ts # Cosine similarity
│   ├── store.ts      # JSON-based vector store
│   ├── engine.ts     # Search pipeline
│   └── index.ts
├── types/            # TypeScript interfaces
│   └── index.ts
└── utils/            # Shared utilities
    ├── config.ts     # Environment config loader
    ├── format.ts     # CLI output formatting
    └── hash.ts       # Deterministic chunk IDs

data/
└── notes/            # Your notes go here

scripts/
└── export-oss.js     # Create an open-source-safe repo copy
```

---

## Contributing

Issues and pull requests are welcome.

- use GitHub Issues for bugs, regressions, and feature requests
- use X for general questions or contact: https://x.com/saulfloresjr
- see `CONTRIBUTING.md` for the contribution workflow

## License

MIT. See `LICENSE`.

---

## How It Works

### Pipeline

```
Files → Notes → Chunks → Embeddings → Vector Store + ANN Index + Graph Index
                                                                     ↓
Query → Hybrid Retrieve Seeds → Graph Expansion → Model Rerank → Context Answer
```

### Chunking Strategy

Documents are split on paragraph boundaries (double newlines) and merged to a target of ~500 characters per chunk. This preserves natural text boundaries while keeping chunks large enough for meaningful embeddings.

### Metadata

Each chunk carries metadata from its source:
- **Source file** — which file the chunk came from
- **Chunk position** — where in the document (e.g., chunk 2/5)
- **Modification time** — when the source file was last modified
- **Tags** — extracted from YAML frontmatter (if present)
- **Importance** — manual weight from frontmatter (`importance` or `priority`)

### Ranking

Vector ranking still uses the phase-two weighted score:

```text
vector_score = alpha * similarity + beta * recency + gamma * importance
```

Weights are treated as relative and normalized internally, so `0.7 / 0.2 / 0.1` behaves the same as `7 / 2 / 1`.

Recency uses exponential decay with a configurable half-life. A note modified today scores near `1.0`; older notes decay smoothly over time instead of dropping off at a hard cutoff.

### Hybrid Search

Keyword ranking uses a small BM25-style scorer over chunk text. The final score blends both retrieval modes:

```text
final = lambda * vector_score + (1 - lambda) * keyword_score
```

The CLI prints the hybrid-ranked results and a side-by-side comparison of the top vector, keyword, and hybrid matches so you can see where exact-token and semantic retrieval differ.

### Two-Stage Retrieval

Phase five adds a precision layer on top of hybrid retrieval:

1. retrieve a candidate set with ANN-backed hybrid search
2. send the top `RERANK_CANDIDATES` results to a reranker model
3. reorder the final `top-k` by rerank score

The default reranker uses `gpt-4o-mini` through the same OpenAI API key already used for embeddings. The CLI shows both the retrieved hybrid score and the final rerank score, plus a before/after comparison.

### Graph Retrieval

Phase six adds a graph sidecar at `.recoryx/graph.json`. It currently builds three relationship types:

- `context` edges between neighboring chunks in the same source
- `similarity` edges between semantically close chunks
- `manual` edges from frontmatter links such as:

```yaml
---
links: [other-note.md]
---
```

At query time, Recoryx:

1. retrieves a small hybrid seed set
2. expands through graph neighbors
3. adds graph proximity as a ranking signal
4. reranks the expanded set with the phase-five model reranker

The CLI shows both the original hybrid ranking and the graph-aware ranking before reranking.

### Context Assistant

Phase eight extends the workflow layer with local git activity. The `context` command is project-first by default, while keeping core philosophy available as a separate corpus.

It synthesizes a concise workstream summary with:

- next actions
- blockers
- changed files
- recent commits
- current branch
- saved local context snapshots
- diff view against the previous snapshot for the same query

It still includes:

- relevant files
- relevant notes
- recent workspace files
- connected concepts

Example:

```bash
npm run context
npm run context -- "what changed in ranking and search?"
npm run context -- --since-last
npm run context -- "what matters right now?" --corpus all
```

By default, each `context` run also saves a local snapshot at `.recoryx/context-history.json`. Use `--since-last` to compare the current output against the most recent saved snapshot for the same query and corpus selection.

Use `recoryx resume` to restore the latest saved snapshot for a corpus after restarting your terminal or machine. This gives you continuity from local saved state even though the assistant model itself is stateless.

Use `recoryx resume-workflow` when you want a fuller recovery pass that combines the latest snapshot, current git drift, and fresh retrieval evidence through a LangGraph workflow.

Workflow runs are now persisted locally, so you can inspect them with `recoryx workflows` and rerun a prior recovery flow with `recoryx resume-workflow --continue <workflow-id>`.

Trace events are also persisted locally so routing and workflow execution can be audited afterward with `recoryx trace <id>`.

Use `recoryx agent` when you want the system to choose between search, context recovery, resume, and tool discovery for you. This is the first LangChain-powered routing layer above the deterministic Recoryx commands.

When a routed workflow wants to perform a write-capable action such as re-indexing a corpus, Recoryx now creates an approval request instead of acting immediately. Review it with `recoryx approvals`, then explicitly run `recoryx approve <id>` or `recoryx deny <id>`.

If you want the approved action to run later instead of blocking the current session, use `recoryx approve <id> --background`. That queues a job which you can inspect with `recoryx jobs` and execute with `recoryx run-jobs`.

The `project` corpus excludes the configured `core` directory automatically when the core notes live inside your repo, so active indexing stays focused on current work.

### Storage

Each corpus has its own vector store, ANN index, and graph sidecar under `.recoryx/`. Context snapshots live at `.recoryx/context-history.json`.

### ANN Retrieval

Phase four adds a local approximate nearest neighbor layer using a coarse centroid index. At query time, Recoryx:

1. embeds the query
2. probes the nearest ANN centroids
3. unions those vector candidates with top keyword matches
4. runs the hybrid ranker on that reduced set

On small corpora, ANN may not be faster than exact search. The included benchmark command helps you measure the tradeoff on your own data.

### Benchmarking

```bash
npm run benchmark -- "behavior signal truth"
```

The benchmark compares exact ranking and ANN-backed ranking, reports average latency, and shows overlap at `top-k`.

---

## Configuration

All settings can be configured via `.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_API_KEY` | *(required)* | Your OpenAI API key |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Model for embeddings |
| `CORE_DIR` | `./data/notes` | Directory of slow-changing core notes |
| `PROJECT_DIR` | `.` | Directory of active project files |
| `CORE_STORE_PATH` | `./.recoryx/core-store.json` | Where to save the core vector store |
| `PROJECT_STORE_PATH` | `./.recoryx/project-store.json` | Where to save the project vector store |
| `TOP_K` | `5` | Default number of results |
| `RANK_ALPHA` | `0.7` | Relative weight for semantic similarity |
| `RANK_BETA` | `0.2` | Relative weight for recency decay |
| `RANK_GAMMA` | `0.1` | Relative weight for manual importance |
| `RECENCY_HALF_LIFE_DAYS` | `30` | Recency decay half-life |
| `HYBRID_LAMBDA` | `0.7` | Blend factor for vector vs keyword ranking |
| `CORE_ANN_PATH` | `./.recoryx/core-ann-index.json` | Where to save the core ANN index |
| `PROJECT_ANN_PATH` | `./.recoryx/project-ann-index.json` | Where to save the project ANN index |
| `ANN_CENTROID_COUNT` | `0` | ANN centroid count (`0` chooses automatically) |
| `ANN_PROBE_COUNT` | `1` | Number of ANN centroids to probe per query |
| `GRAPH_DELTA` | `0.15` | Relative weight for graph proximity |
| `CORE_GRAPH_PATH` | `./.recoryx/core-graph.json` | Where to save the core graph index |
| `PROJECT_GRAPH_PATH` | `./.recoryx/project-graph.json` | Where to save the project graph index |
| `AGENT_MODEL` | `gpt-4o-mini` | Model used for LangChain routing |
| `APPROVALS_PATH` | `./.recoryx/approvals.json` | Where to store approval requests |
| `JOBS_PATH` | `./.recoryx/jobs.json` | Where to store queued background jobs |
| `WORKFLOW_STATE_PATH` | `./.recoryx/workflows.json` | Where to store persisted workflow runs |
| `TRACES_PATH` | `./.recoryx/traces.json` | Where to store trace events |
| `GRAPH_SIMILARITY_NEIGHBORS` | `2` | Similarity edges per chunk |
| `GRAPH_SIMILARITY_THRESHOLD` | `0.75` | Minimum similarity for graph edges |
| `GRAPH_SEED_COUNT` | `3` | Number of retrieved seeds to expand |
| `GRAPH_NEIGHBOR_COUNT` | `3` | Maximum neighbors to follow per seed |
| `ASSISTANT_MODEL` | `gpt-4o-mini` | Model used for context summaries |
| `CONTEXT_TOP_K` | `8` | Number of retrieved chunks passed to the assistant |
| `CONTEXT_HISTORY_PATH` | `./.recoryx/context-history.json` | Where to save context snapshots |
| `CONTEXT_HISTORY_LIMIT` | `50` | Maximum number of context snapshots to retain |
| `RERANK_MODEL` | `gpt-4o-mini` | Model used for second-stage reranking |
| `RERANK_CANDIDATES` | `20` | Number of retrieved candidates to rerank |

---

## Curriculum Roadmap

This project is now on Phase 8 of a progressive retrieval curriculum. Each phase builds on the previous:

| Phase | Project | Status |
|-------|---------|--------|
| 0 | Semantic Radar (embedding intuition) | — |
| 1 | Search My Brain v1 | Complete |
| 2 | Smart Ranking Engine (recency + importance) | Complete |
| 3 | Hybrid Search (vector + keyword) | Complete |
| 4 | Production-Ready Retrieval (ANN indexing) | Complete |
| 5 | Two-Stage Retrieval (reranking) | Complete |
| 6 | Synkyr-Lite (vector graph memory) | Complete |
| 7 | Context-Aware Assistant (workflow integration) | Complete |
| **8** | **Workstream Memory (git-aware context + snapshots)** | **← You are here** |

### Extension Points (marked with TODO in code)

- **Phase 2**: Weighted scoring (`similarity + recency + importance`) with score breakdown
- **Phase 3**: BM25-style keyword search + hybrid scoring with side-by-side comparison
- **Phase 4**: Local ANN candidate index + latency benchmarking
- **Phase 5**: Second-stage reranking over top retrieved candidates
- **Phase 6**: Graph neighbors expansion and graph-aware ranking
- **Phase 7**: Multi-source ingestion and context-aware assistant output
- **Phase 8**: Git-aware workstream summaries, concept scoring, and snapshot diffs

---

## Design Decisions

1. **JSON over SQLite** — Simplest thing that works. Easy to inspect, debug, and understand. A local ANN sidecar index adds faster candidate generation without changing the inspectable store format.

2. **Paragraph-based chunking** — Preserves natural text boundaries. Fixed-character splitting cuts mid-sentence; paragraph splitting keeps coherent thoughts together.

3. **Pluggable embeddings interface** — The `EmbeddingProvider` interface means you can swap OpenAI for Ollama, Cohere, or local models without changing any search logic.

4. **ANN as candidate generation** — Phase four narrows vector candidates with a local centroid index, then runs the same hybrid ranker over that reduced set. Later phases stack graph expansion and reranking on top.

5. **Two-stage ranking** — The first pass is cheap retrieval intuition. The second pass is slower and more precise. Keeping them separate makes the tradeoff visible and configurable.

6. **Graph as context memory** — Retrieved chunks can activate neighbors that were not top vector hits on their own. This lets the system surface locally connected context instead of only nearest-vector matches.

7. **Deterministic chunk IDs** — Hash of `source + index` means re-indexing the same file produces the same IDs, enabling future incremental updates.

---

## License

MIT
