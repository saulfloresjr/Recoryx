# Vector Graphs + IR Systems Curriculum

## Goal
Use project-based work to build real signal in retrieval, ranking, vector search, graph memory, and developer-facing search systems. Each phase should produce:

- a working repo
- a short demo or screenshot
- a short public write-up or X post

This curriculum is meant to be implemented with a modern coding agent workflow and can be scaffolded effectively with Codex.

---

## Phase 0 — Meaning Has Coordinates
**Duration:** 1–2 days  
**Goal:** Make vectors feel real, not abstract.

### Project 0: Semantic Radar
Build a tiny script that:
- takes 20–50 sentences from your own notes, ideas, or random text
- generates embeddings
- computes cosine similarity between all pairs
- prints the top similar pairs
- optionally projects vectors into 2D with PCA for visualization

### What to notice
- similar meaning clusters naturally
- words matter less than direction
- semantic similarity is geometric, not symbolic

### Output
- small repo
- screenshot of similarity output or cluster plot
- short X post explaining what you learned

### Skills practiced
- embeddings pipeline
- cosine similarity
- vector intuition
- small-scale data processing

---

## Phase 1 — Core IR Engine
**Duration:** 3–5 days  
**Goal:** Build your first retrieval system from scratch.

### Project 1: Search My Brain v1
Build a local vector search engine that:
- chunks documents from your notes, code, and ideas
- generates embeddings for each chunk
- stores them in a simple array, JSON file, or SQLite database
- accepts a query
- embeds the query
- computes cosine similarity
- returns top K results

### Stretch
- add metadata filters like tags and timestamps
- expose the search as a tiny CLI or local API
- make the output clean and readable

### What to notice
- retrieval is an end-to-end pipeline
- the system becomes more valuable when it feels usable
- developer experience starts at the first query result

### Output
- repo with README
- short demo video or terminal recording
- short public post

### Skills practiced
- chunking
- embeddings generation
- retrieval flow
- top-K selection
- basic DX thinking

---

## Phase 2 — Ranking and Relevance
**Duration:** 3–5 days  
**Goal:** Move from similar to useful.

### Project 2: Smart Ranking Engine
Upgrade Project 1 with a weighted score:

```text
score = α * similarity + β * recency + γ * importance
```

Implement:
- timestamp decay so older items score lower
- manual importance weights
- combined ranking output
- visible score breakdown per result

### Stretch
- add feedback loops
  - click boosts score
  - ignore decays score
- persist adjusted scores over time

### What to notice
- retrieval is not just search
- ranking is judgment
- useful systems decide what matters, not just what is close

### Output
- before and after comparison
- updated repo
- short post on ranking tradeoffs

### Skills practiced
- scoring systems
- recency decay
- weighted ranking
- relevance tradeoffs

---

## Phase 3 — Hybrid Search
**Duration:** 3–4 days  
**Goal:** Combine symbolic and semantic retrieval.

### Project 3: Hybrid Search Engine
Add keyword search and combine it with vector similarity.

```text
final = λ * vector_score + (1 - λ) * keyword_score
```

Implement:
- a simple keyword baseline using TF, BM25-style logic, or a library
- vector retrieval from earlier phases
- merged ranking function
- side-by-side result comparison

### What to notice
- embeddings miss exact tokens sometimes
- keywords miss meaning sometimes
- hybrid systems are more robust

### Output
- comparison examples for exact vs semantic vs hybrid
- short demo
- public post on precision and recall

### Skills practiced
- BM25-style retrieval
- hybrid scoring
- search evaluation intuition
- precision and recall thinking

---

## Phase 4 — Vector Database and ANN
**Duration:** 3–5 days  
**Goal:** Scale beyond toy systems.

### Project 4: Production-Ready Retrieval
Replace local brute-force search with a vector index.

Use one of:
- FAISS locally
- Pinecone
- Weaviate

Implement:
- index creation
- top-K ANN retrieval
- latency benchmarking versus brute force
- comparison of exact versus approximate results

### What to notice
- search quality is not the only metric
- latency changes product feel
- approximate search exists because scale changes the rules

### Output
- benchmark table
- repo update
- short write-up on speed versus accuracy

### Skills practiced
- ANN concepts
- vector indexing
- benchmarking
- production tradeoffs

---

## Phase 5 — Re-ranking with Models
**Duration:** 3–5 days  
**Goal:** Add a precision layer.

### Project 5: Two-Stage Retrieval System
Build a two-stage pipeline:
1. vector search retrieves top 20
2. reranking model reorders them with more precision

Use:
- Cohere rerank API
- or a Hugging Face cross-encoder model

### What to notice
- first pass is fast intuition
- second pass is careful judgment
- this is where research becomes product quality

### Output
- before and after reranking comparison
- short demo
- public explanation of two-stage retrieval

### Skills practiced
- candidate generation
- cross-encoder reranking
- ranking quality analysis
- multi-stage IR design

---

## Phase 6 — Vector Graph Memory Engine
**Duration:** 1–2 weeks  
**Goal:** Build a flagship system that combines semantics with structure.

### Project 6: Synkyr-Lite
Build a vector graph system with:

#### Nodes
Each node contains:
```json
{
  "id": "...",
  "text": "...",
  "embedding": [...],
  "importance": 0.8,
  "timestamp": "..."
}
```

#### Edges
- manual links
- inferred similarity links
- logical or contextual relationships

#### Query pipeline
When the user queries:
1. embed the query
2. retrieve top K nodes by vector similarity
3. expand graph neighbors
4. rerank the combined set

#### Scoring
```text
score = α * similarity + β * importance + γ * recency + δ * graph_proximity
```

### Stretch
- belief decay over time
- reinforcement when nodes are reused
- context-based activation
- edge weights

### What to notice
- this is no longer search
- the system remembers, forgets, and prioritizes
- graph structure adds context that vector search alone cannot express

### Output
- flagship repo
- strong README
- demo video
- short public write-up

### Skills practiced
- graph data modeling
- vector plus graph hybrid retrieval
- context expansion
- advanced ranking
- system design

---

## Phase 7 — Real-World Workflow Integration
**Duration:** 1 week  
**Goal:** Connect retrieval to actual work.

### Project 7: Context-Aware Assistant
Hook the system into something real.

Options:
- codebase + notes + commits
- browser history + notes
- project documents + ideas

Example query:
- what was I working on?

Possible outputs:
- relevant files
- relevant notes
- recent commits
- connected concepts

### What to notice
- retrieval becomes ambient intelligence
- context is more useful when it appears before you need it
- this is where a prototype starts to feel like a product

### Output
- demo video
- repo update
- short post showing real workflow value

### Skills practiced
- systems integration
- context-aware retrieval
- product framing
- workflow automation

---

## Recommended Stack
- **Language:** TypeScript / Node
- **Embeddings:** OpenAI embeddings or sentence-transformers
- **Local vector search:** brute force first, then FAISS or a hosted vector DB
- **Graph layer:** adjacency list first, later Neo4j if needed
- **Reranking:** Cohere API or Hugging Face cross-encoder
- **Orchestration:** custom loops first, LangGraph later if useful

---

## Meta-Progression
Each phase upgrades your mental model:

- vectors → meaning
- retrieval → memory
- ranking → judgment
- hybrid → robustness
- ANN → scale
- reranking → precision
- graphs → structure
- integration → reality

---

## Final Positioning
Most people stop at:

> I can build RAG

This path moves toward:

> I can build search systems that decide what matters before I even ask

That is stronger signal for software engineering roles focused on retrieval, ranking, DX, and applied AI systems.

---

# Meta Prompt for OpenAI Codex

Use this prompt in Codex CLI, Codex IDE, or Codex cloud to scaffold the first project.

## Prompt

You are helping me build **Project 1: Search My Brain v1**, the first practical project in a retrieval and vector search curriculum.

## Goal
Create a minimal but clean TypeScript/Node project that implements a local vector search engine over my notes.

The project should be designed for learning first, but structured like something I could later evolve into a real developer-facing product.

## Product intent
This is not a chatbot. It is a retrieval tool.
The core purpose is:
- ingest personal notes or text files
- chunk them into searchable units
- generate embeddings
- store chunks with metadata
- accept a query
- embed the query
- compute similarity
- return top K results in a readable format

The result should feel simple, fast, and understandable.

## Requirements
Use:
- TypeScript
- Node.js
- a simple local storage approach first, preferably JSON or SQLite
- OpenAI embeddings or a pluggable embeddings interface so I can swap providers later

Create the initial structure for:
- `src/ingest/`
- `src/embed/`
- `src/search/`
- `src/types/`
- `src/utils/`
- `src/cli/`
- `data/`
- `scripts/`
- `.env.example`
- `README.md`

## Functional requirements
Implement a first version with:
1. file ingestion from a local folder of notes
2. chunking logic
3. embedding generation abstraction
4. cosine similarity function
5. top-K retrieval
6. a CLI command to index notes
7. a CLI command to query indexed notes
8. metadata support for:
   - source file
   - timestamp if available
   - tags if easy to support

## Constraints
- Keep the code modular and readable
- Prefer explicit code over clever abstractions
- Add comments where architectural decisions matter
- Avoid unnecessary frameworks
- Do not overbuild
- Make the project easy to run locally

## Output expectations
I want you to:
1. scaffold the file tree
2. create the initial TypeScript files
3. implement the minimal end-to-end flow
4. write a README with setup and usage
5. add TODO notes where the next curriculum phases would plug in, such as:
   - ranking
   - hybrid search
   - ANN indexing
   - reranking
   - graph expansion

## Development style
Think like a product-minded engineer working on retrieval infrastructure.
Care about:
- developer experience
- clean CLI behavior
- understandable output
- extensibility without overengineering

## Before coding
First, inspect the repository and summarize:
- what files already exist
- what can be reused
- what should be created fresh

Then propose a short implementation plan.

After that, begin scaffolding and implementation.

## If the repo is empty
If the repository is empty, create the entire initial structure from scratch.

## If you need to make choices
Default to the simplest path that preserves clarity and future extensibility.

## Definition of done
The project is done when I can:
- place text files in a local folder
- run one command to index them
- run another command to search them
- see the most relevant chunks returned with similarity scores and source metadata

---

## Optional follow-up prompt for Codex
After the initial scaffold is complete, use this follow-up:

Refactor this project gently for clarity and prepare it for Phase 2 of the curriculum.
Add a ranking layer that supports:
- similarity
- recency
- importance

Do not fully implement all advanced features yet.
Instead, create the right interfaces and minimal scaffolding so the project can evolve without needing a rewrite.
Preserve simplicity.

