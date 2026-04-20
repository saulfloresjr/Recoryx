# Recoryx

Local semantic search for your own notes and documents.

Recoryx is a TypeScript CLI that indexes local files into chunks, generates embeddings with OpenAI, and retrieves relevant passages with hybrid ranking, ANN candidate selection, graph expansion, reranking, and a context summary command.

Its core philosophy is simple: Recoryx is a system that returns you to the core of your own thinking, through a mechanism you do not have to see.

## What It Does

- indexes a local notes directory into a JSON store
- supports plain text, markdown, PDF, DOCX, HTML, EPUB, CSV, TSV, JSON, and common code files
- searches by meaning instead of exact words alone
- blends semantic and keyword signals for more stable retrieval
- includes chunk inspection and ANN benchmarking commands
- can generate a short context summary over retrieved results

## Requirements

- Node.js
- npm
- an OpenAI API key

## Quick Start

Install dependencies and create your local environment file:

```bash
npm install
cp .env.example .env
```

Add your OpenAI key to `.env`:

```bash
OPENAI_API_KEY=your_key_here
```

By default, Recoryx reads files from `data/notes/`. That directory is gitignored so your personal notes do not get committed by accident.

## How To Use

1. Put your notes or documents in `data/notes/`.
2. Index them:

```bash
npm run index
```

3. Search the index:

```bash
npm run search -- "your query"
```

Example:

```bash
npm run search -- "how does hybrid ranking work"
```

To index a different directory:

```bash
npx tsx src/cli/index.ts index --dir ./my-notes
```

## Useful Commands

```bash
# Index the default notes directory
npm run index

# Search indexed content
npm run search -- "your query"

# Inspect indexed chunks
npm run chunks
npm run chunks -- behavior.md

# Summarize current context
npm run context
npm run context -- "what was I working on?"

# Compare exact vs ANN retrieval
npm run benchmark -- "your query"
```

## Configuration

Main settings live in `.env`:

- `OPENAI_API_KEY`
- `NOTES_DIR`
- `STORE_PATH`
- `EMBEDDING_MODEL`
- `TOP_K`
- `RANK_ALPHA`, `RANK_BETA`, `RANK_GAMMA`
- `HYBRID_LAMBDA`
- `ANN_PATH`, `ANN_CENTROID_COUNT`, `ANN_PROBE_COUNT`
- `GRAPH_PATH`, `GRAPH_DELTA`, `GRAPH_SIMILARITY_NEIGHBORS`, `GRAPH_SIMILARITY_THRESHOLD`
- `GRAPH_SEED_COUNT`, `GRAPH_NEIGHBOR_COUNT`
- `RERANK_MODEL`, `RERANK_CANDIDATES`
- `ASSISTANT_MODEL`, `CONTEXT_TOP_K`

## Notes

- indexed vectors and sidecar indexes are written to `.recoryx/`
- retrieval is local, but file content is sent to OpenAI for embeddings and model-based features
- this repository intentionally does not include personal note content

## License

MIT
