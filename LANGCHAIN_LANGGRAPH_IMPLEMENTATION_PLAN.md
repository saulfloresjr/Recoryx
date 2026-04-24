# LangChain + LangGraph Implementation Plan

## Objective

Design a practical integration plan for adding LangChain and LangGraph to Recoryx without discarding the retrieval and continuity work that already exists.

The goal is not to turn Recoryx into a generic agent shell. The goal is to make Recoryx better at:

- recovering user continuity after interruption
- enabling fast, low-friction context switching across modes of work
- orchestrating multi-step work over local context
- routing the right tools at the right time
- persisting state across sessions
- making higher-level workflows reliable and inspectable

## Product North Star

Recoryx should reduce the activation energy required to switch into and out of a mode of work.

The ideal user experience is:

- the user is coding
- the user switches to a different activity such as 3D printing, walking, exercise, or planning
- the user comes back later
- one command reconstructs what mattered, what changed, and what the next action should be

In other words, the product goal is not just continuity.

The product goal is:

**context switching with near-zero cognitive reload cost**

## Executive Summary

Recoryx already has strong local primitives:

- corpus-aware indexing (`core`, `project`)
- retrieval pipeline with ANN, graph expansion, and reranking
- git-aware context recovery
- saved context snapshots
- `resume` for continuity after restarts

LangChain and LangGraph add value when they are used as an orchestration layer above those primitives.

Recommended architecture:

- keep Recoryx retrieval, indexing, git, and snapshot logic as the source of truth
- use LangChain for model/tool abstractions and prompt composition
- use LangGraph for long-running, resumable, stateful workflows
- expose agent behavior through new commands rather than replacing `search`, `context`, or `resume`

This architecture is especially valuable if Recoryx is framed as a context-switching assistant instead of only a retrieval assistant.

## User Value

## What improves for the user

1. **Lower cognitive load during context switching**

The user does not need to mentally reconstruct:

- what they were doing
- why it mattered
- what changed since then
- what the very next action should be

This reduces the cost of switching between different work modes.

2. **Less amnesia after interruptions**

The user can restart after a crash, lost terminal session, or context switch and recover not just a snapshot, but an active workflow state.

3. **Higher-level commands instead of manual command chains**

Instead of manually running:

- `index project`
- `context`
- `search`
- `resume`

the user can run a workflow command that decides the right sequence.

4. **More reliable multi-step work**

LangGraph can hold state across steps such as:

- inspect current branch and dirty files
- retrieve project context
- compare against prior snapshots
- propose next actions
- ask for approval before a risky action

5. **Better separation between deterministic systems and model reasoning**

Today some commands are partly deterministic and partly LLM-based. LangChain/LangGraph gives a clearer orchestration boundary:

- local tools provide evidence
- the model reasons over evidence
- the graph decides what happens next

6. **Observability and debuggability**

If a workflow gives a bad answer, you can inspect:

- which tools ran
- what state was carried forward
- where the routing decision went wrong

This is much stronger than a single opaque LLM call.

## Primary User Story

The clearest target user story is:

1. the user is deep in coding work
2. the user switches to another domain such as 3D printing, exercise, errands, or planning
3. time passes and working memory decays
4. the user returns and runs one command
5. Recoryx restores the active context with minimal thinking overhead

The output should answer, in order:

- what was I doing?
- why was I doing it?
- what changed while I was away?
- what should I do next?
- what should I ignore for now?

That is the real value-added lens for every LangChain/LangGraph decision.

## The most important value-added feature

The highest-value end-user outcome is:

**resumable, tool-driven context switching**

Meaning:

- “What was I doing?”
- “Why did it matter?”
- “What changed since then?”
- “What should I do next?”
- “Continue the workflow from where it left off.”

That is where LangGraph is strongest for this project.

## Value Filter For Every New Feature

Every LangChain/LangGraph feature should be evaluated against this question:

**Does this reduce the cognitive cost of switching back into work?**

If the answer is no, it is probably lower priority.

That means priority should go to features that improve:

- recovery speed
- clarity of next action
- continuity of reasoning
- trust in what the system restored

It means lower priority should go to features that are interesting architecturally but do not improve the user’s return-to-work experience.

## Requested Feature Mapping

The requested features should map to Recoryx like this:

1. **Agent routing**
Route user intent to the right workflow:
- retrieval-only query
- work recovery query
- planning query
- indexing/refresh query
- repo-inspection query

2. **Tool calling**
Wrap existing local operations as tools:
- search corpus
- summarize context
- resume snapshot
- inspect git state
- load chunks
- index core/project
- diff snapshots

3. **Memory/state persistence**
Persist graph state locally using the existing `.recoryx` directory.

4. **Multi-step workflows**
Run sequences like:
- gather evidence
- retrieve context
- synthesize status
- ask approval
- continue or stop

5. **Human-in-the-loop approvals**
Pause before actions like:
- re-indexing a large corpus
- applying destructive operations
- writing persistent workflow state changes

6. **Retrieval orchestration**
Choose between:
- `project`
- `core`
- `all`

and optionally decide whether to run `resume`, `context`, `search`, or a combined workflow.

7. **Background jobs**
Run non-interactive long work such as:
- project re-index
- snapshot refresh
- continuity digest generation

8. **Resumable sessions**
Persist workflow execution state so a run can continue after interruption.

9. **Graph-based task execution**
Represent workflows as explicit nodes and transitions, not just nested functions.

10. **Observability/tracing**
Record workflow steps, tool calls, routing decisions, and model outputs for debugging.

## Design Principles

1. Keep the existing retrieval engine

Do not replace:

- `src/search/pipeline.ts`
- local corpus stores
- git context collection
- snapshot history

These are product assets, not scaffolding to throw away.

2. Use LangGraph for orchestration, not raw retrieval

LangGraph should call Recoryx tools. It should not own vector search internals.

3. Prefer local state over hidden model memory

Session continuity should come from persisted state, not assumptions about model learning.

4. Keep deterministic fallbacks

Any LangChain/LangGraph path should degrade gracefully to current deterministic commands when model or graph orchestration fails.

5. CLI-first before service-first

Recoryx is currently CLI-first. Add orchestration in the CLI first, then consider background services later.

## Recommended Architecture

## Layer 1: Existing Recoryx Core

Keep as-is and expose as internal tools:

- indexing
- search pipeline
- context pipeline
- resume pipeline
- git evidence
- snapshot history

## Layer 2: LangChain Tool Layer

Create wrappers around existing functions.

Suggested tool set:

- `search_context_tool`
- `context_summary_tool`
- `resume_snapshot_tool`
- `git_status_tool`
- `index_corpus_tool`
- `chunks_tool`
- `snapshot_diff_tool`

These should call the existing code paths, not reimplement logic.

## Layer 3: LangGraph Workflow Layer

Create stateful workflows for major use cases.

Suggested initial graphs:

1. `resume_graph`
- load latest snapshot
- inspect current git drift
- retrieve supporting project context
- produce a resumable brief

This should become the core context-switch recovery path.

2. `work_recovery_graph`
- classify user query
- choose corpus
- gather git evidence
- retrieve context
- summarize next steps

This should handle explicit context reload questions after switching tasks.

3. `refresh_graph`
- inspect stale state
- decide whether reindex is needed
- ask for approval if expensive
- reindex selected corpus
- save a fresh snapshot

4. `planning_graph`
- gather project state
- retrieve related docs/notes/code
- produce a structured implementation plan

## Layer 4: Local Workflow Persistence

Persist graph state under `.recoryx/graph-state/` or similar.

Recommended persisted entities:

- workflow id
- workflow type
- current node
- current state object
- started/updated timestamps
- status: running, waiting_for_approval, completed, failed
- last tool outputs summary

## Proposed User-Facing Commands

Keep current commands. Add higher-level orchestration commands.

Suggested additions:

- `recoryx agent "<query>"`
- `recoryx resume-workflow`
- `recoryx approvals`
- `recoryx jobs`
- `recoryx trace <workflow-id>`

### Command intent

`recoryx agent "what should I work on next?"`
- routes to work recovery or planning graph

`recoryx resume-workflow`
- resumes the last interrupted graph execution

`recoryx approvals`
- shows paused nodes waiting for user input

`recoryx jobs`
- lists background indexing or digest tasks

`recoryx trace <workflow-id>`
- prints execution trace for debugging and trust

## Where LangChain Fits Best

LangChain is most useful here for:

- prompt templates
- structured output parsing
- tool registration
- model abstraction
- message/state normalization

It is less valuable if used just to replace direct OpenAI calls without changing product behavior.

## Where LangGraph Fits Best

LangGraph is most useful here for:

- resumable execution
- branching logic
- approval gates
- state machines for CLI workflows
- long-running or multi-step jobs

It is the right fit for the continuity problem.

## Implementation Phases

## Phase LG1: Tool Abstraction

Objective:

Wrap existing core functions as LangChain tools without changing behavior.

Deliverables:

- tool wrappers for search, context, resume, git, chunks, index
- shared schemas for tool inputs/outputs
- unit tests for tool adapters

User value:

- none directly yet, but it prepares safe reuse of current logic

## Phase LG2: Intent Router

Objective:

Add a router that decides which workflow or tool path to use.

Routing categories:

- retrieve information
- recover work
- plan changes
- refresh context
- inspect corpus

User value:

- fewer manual command choices
- better defaults for `project` vs `core`

## Phase LG3: Resume Graph

Objective:

Implement the first real LangGraph workflow around continuity.

Flow:

1. load latest relevant snapshot
2. inspect current branch and drift
3. retrieve supporting project context
4. synthesize current status
5. emit structured next actions

User value:

- recover after restart with much less amnesia
- better than today’s simple `resume`, because it recomputes active state

## Phase LG4: Approval Gates

Objective:

Add explicit pause points.

Approval candidates:

- large re-index operations
- corpus-wide refresh
- expensive multi-step workflows
- any future write operation

User value:

- trust and safety
- less accidental expensive work

## Phase LG5: Background Jobs

Objective:

Allow long operations to run outside the immediate CLI session.

Suggested jobs:

- project reindex
- overnight context digest
- snapshot refresh after large change sets

User value:

- less waiting in the foreground
- continuity artifacts stay fresh automatically

## Phase LG6: Workflow Persistence

Objective:

Persist LangGraph executions so they can resume after interruption.

User value:

- crash-resistant workflows
- stronger continuity than stateless commands

## Phase LG7: Tracing and Observability

Objective:

Add local traces for:

- routing decisions
- tool calls
- node transitions
- prompt/model outputs summary

User value:

- better trust
- better debugging
- less hallucination hiding inside orchestration

## Integration Points In The Current Codebase

Recommended touchpoints:

- `src/cli/index.ts`
  Add new high-level commands

- `src/cli/commands/`
  Add orchestration-facing commands such as `agent`, `resume-workflow`, `jobs`, `trace`

- `src/context/`
  Reuse current assistant logic as a tool or node step, not as the whole orchestration engine

- `src/search/pipeline.ts`
  Keep as the retrieval primitive behind tools

- `src/context/history.ts`
  Reuse for snapshot grounding and continuity

- `src/corpus/`
  Reuse for corpus-aware routing

- `src/git/`
  Reuse for live project drift evidence

Suggested new folders:

- `src/agents/`
- `src/agents/tools/`
- `src/agents/graphs/`
- `src/agents/state/`
- `src/agents/tracing/`

## State Model Recommendation

Suggested shared workflow state:

```ts
interface WorkflowState {
  workflowId: string;
  workflowType: "resume" | "recovery" | "planning" | "refresh";
  query: string;
  corpus: "core" | "project" | "all";
  branchName: string | null;
  changedFiles: string[];
  recentCommits: string[];
  snapshotId: string | null;
  retrievedSources: string[];
  nextActions: string[];
  blockers: string[];
  approvalRequired: boolean;
  approvalReason: string | null;
  status: "running" | "waiting_for_approval" | "completed" | "failed";
}
```

## Suggested MVP

Do not try to implement everything at once.

Best MVP:

1. LangChain tool wrappers around existing Recoryx functions
2. LangGraph `resume_graph`
3. local workflow state persistence
4. one new user command: `recoryx agent` or `recoryx resume-workflow`
5. local trace output for each workflow run

Refined MVP framing:

The MVP should be judged by one concrete test:

- the user leaves a coding task
- switches to another domain for a while
- comes back cold
- runs one command
- can continue meaningful work in under a minute

Why this MVP:

- directly improves continuity
- directly reduces reactivation cost after a context switch
- leverages current strengths
- creates the base for routing, approvals, and jobs later
- avoids rebuilding the entire app around an agent framework prematurely

## Risks

## Risk: Over-engineering

If LangChain/LangGraph are introduced too early at the center of everything, the codebase may become more complex without improving user outcomes.

Mitigation:

- keep existing commands and retrieval core intact
- add orchestration only where it provides clear workflow value

## Risk: Opaque behavior

Graph-based systems can feel harder to debug than direct commands.

Mitigation:

- add traces early
- keep deterministic tools visible and inspectable

## Risk: Duplicated logic

Reimplementing search, context, or snapshot logic inside LangChain tools would create drift.

Mitigation:

- wrap existing modules instead of rewriting them

## Risk: Too much model dependency

If routing and workflow quality depend entirely on one LLM call, continuity may still feel fragile.

Mitigation:

- preserve deterministic state, routing hints, and fallback paths

## Suggested Decision

Recommended decision:

**Adopt LangChain and LangGraph incrementally, with continuity workflows first.**

That means:

- LangChain for tools and structured model orchestration
- LangGraph for resumable workflow state machines
- Recoryx core remains the local evidence engine

## Definition Of Success

This integration is successful when a user can:

1. lose their terminal/session
2. switch away to another mode of work or life
3. reopen the project later
4. run one recovery command
5. see what they were doing, why it mattered, what changed, and what to do next
6. continue the workflow with confidence and minimal mental reload

At that point, LangChain/LangGraph will be adding product value rather than just framework complexity.
