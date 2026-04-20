# Recoryx

**Local semantic search for your own notes and documents.**

Recoryx is a TypeScript CLI that indexes local files into chunks, generates embeddings with OpenAI, and retrieves relevant passages with hybrid ranking, ANN candidate selection, graph expansion, reranking, and a context summary command.

Its core philosophy is simple: Recoryx is a system that returns you to the core of your own thinking, through a mechanism you do not have to see.

![Version](https://img.shields.io/badge/version-0.1.0-brightgreen) ![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue) ![License](https://img.shields.io/badge/License-MIT-green)

## Features

- semantic search over local notes and documents
- hybrid ranking that blends vector and keyword signals
- ANN candidate selection for faster retrieval at larger corpus sizes
- graph expansion and reranking for better final context selection
- chunk inspection and benchmarking commands for debugging retrieval behavior
- local JSON storage in `.recoryx/` so the index stays inspectable

## Requirements

- Node.js
- npm
- an OpenAI API key

## Build From Source

Clone the repository, install dependencies, and create your local environment file:

```bash
npm install
cp .env.example .env
```

If you are starting from GitHub:

```bash
git clone https://github.com/saulfloresjr/Recoryx.git
cd Recoryx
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

Build the TypeScript output:

```bash
npm run build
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

## Project Structure

```text
Recoryx/
├── .env.example          # Environment variable template
├── LICENSE               # MIT license
├── README.md             # Project overview and setup
├── package.json          # npm scripts and dependencies
├── tsconfig.json         # TypeScript build configuration
├── data/
│   └── notes/            # Default notes directory (gitignored except .gitkeep)
└── src/
    ├── cli/              # Command-line entrypoint and subcommands
    ├── context/          # Context summary generation
    ├── embed/            # Embedding provider integration
    ├── ingest/           # File reading, parsing, and chunking
    ├── rerank/           # Second-stage reranking
    ├── search/           # Search engine, ANN, graph, and ranking pipeline
    ├── types/            # Shared TypeScript types
    └── utils/            # Config, formatting, and hashing helpers
```

## Notes

- indexed vectors and sidecar indexes are written to `.recoryx/`
- retrieval is local, but file content is sent to OpenAI for embeddings and model-based features
- this repository intentionally does not include personal note content

## Links

- Questions or ideas? Reach out on X: [@saulfloresjr](https://x.com/saulfloresjr)
- Issues: https://github.com/saulfloresjr/Recoryx/issues

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

MIT - see [LICENSE](LICENSE) for details.
