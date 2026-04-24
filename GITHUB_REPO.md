# Recoryx

Local context-aware retrieval over your notes and workspace files.

## GitHub About

- **Description:** Local context-aware retrieval over notes and workspace files with hybrid search, graph expansion, and reranking.
- **Topics:** `rag`, `retrieval`, `semantic-search`, `vector-search`, `typescript`, `cli`, `embeddings`, `local-first`, `knowledge-base`, `openai`
- **Support / Contact:** https://x.com/saulfloresjr
- **License:** MIT

## What It Is

Recoryx is a personal knowledge retrieval engine. It indexes text files into chunks, generates embeddings, and searches them by meaning using vector similarity, keyword scoring, graph expansion, and optional reranking.

It is designed for:

- second-brain style note search
- local RAG workflows
- semantic lookup across notes and workspace files
- explainable retrieval with score breakdowns

## Why It Exists

Most search tools find exact words. Recoryx finds relevant passages by meaning, then shows why each result ranked high.

## Core Features

- vector search over indexed chunks
- ANN candidate selection for faster retrieval at scale
- hybrid ranking using vector and keyword signals
- recency and importance weighting
- graph-based neighbor expansion
- LLM reranking for top candidates
- context summaries for workflow questions
- chunk auditing with a terminal command

## How It Works

1. Read supported files from your notes directory
2. Split files into coherent chunks
3. Generate embeddings for each chunk
4. Store vectors in a local JSON index
5. Search by cosine similarity + ranking signals
6. Expand through graph neighbors when available
7. Rerank the shortlist with an LLM

## Supported Data

Current support includes:

- `.md`
- `.txt`
- `.markdown`
- workspace text files such as `.ts`, `.tsx`, `.js`, `.jsx`, `.json`

Best results come from:

- notes with clear structure
- docs with headings and paragraphs
- files with semantic content

## Requirements

- Node.js
- npm
- OpenAI API key

## Recommended Repo Files

- `README.md` for setup, usage, and command documentation
- `LICENSE` for MIT licensing
- `CONTRIBUTING.md` for contribution and issue guidance
- `.github/ISSUE_TEMPLATE/config.yml` for contact routing

## Setup

```bash
npm install
cp .env.example .env
```

Add your API key to `.env`:

```bash
OPENAI_API_KEY=your_key_here
```

## Usage

Index your content:

```bash
npm run index
```

Search your indexed data:

```bash
npm run search -- "your query"
```

Inspect chunks directly:

```bash
npm run chunks
npm run chunks -- behavior.md
```

Ask for current context:

```bash
npm run context
```

Compare exact vs ANN retrieval:

```bash
npm run benchmark -- "your query"
```

## Configuration

Main settings live in `.env`:

- `OPENAI_API_KEY`
- `NOTES_DIR`
- `WORKSPACE_DIR`
- `EMBEDDING_MODEL`
- `RANK_ALPHA`, `RANK_BETA`, `RANK_GAMMA`, `GRAPH_DELTA`
- `HYBRID_LAMBDA`
- `ANN_PATH`, `ANN_CENTROID_COUNT`, `ANN_PROBE_COUNT`
- `GRAPH_PATH`, `GRAPH_SIMILARITY_NEIGHBORS`, `GRAPH_SIMILARITY_THRESHOLD`
- `RERANK_MODEL`, `RERANK_CANDIDATES`
- `ASSISTANT_MODEL`, `CONTEXT_TOP_K`

## Project Philosophy

- local-first
- inspectable JSON storage
- explicit ranking signals
- simple CLI behavior
- extensible without overengineering

## Repository Structure

- `src/cli/` - terminal commands
- `src/ingest/` - file reading and chunking
- `src/embed/` - embedding provider
- `src/search/` - retrieval, ANN, graph, reranking
- `src/context/` - workflow summary assistant
- `src/types/` - shared interfaces
- `src/utils/` - config, formatting, hashing

## Notes

Recoryx is a retrieval engine, not a chatbot. It is meant to ground answers in your own files and keep the retrieval process understandable.

## Public Links

- X: https://x.com/saulfloresjr
- Issues: use the repository's GitHub Issues tab for bugs and feature requests
