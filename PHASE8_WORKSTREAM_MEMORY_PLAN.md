# Phase 8 Implementation Plan: Workstream Memory

## Objective

Add the next layer above the current `context` command so Recoryx can answer not just "what is related?" but also:

- what changed recently
- what matters now
- what the likely next actions are

The first implementation slice should be **git-aware next actions**. This gives the largest product jump with the smallest architecture change.

## Why This Is The Right Next Step

Phase 7 already does retrieval-backed workflow summarization over notes and workspace files. The current boundary is that it is still mostly passive:

- it summarizes retrieved evidence
- it lists relevant files and notes
- it shows recent workspace files
- it surfaces connected concepts from tags

What it does not yet do is reason over active work. The missing signal is change activity.

Git metadata fills that gap with low implementation risk and strong workflow value.

## Product Outcome

After this phase, `recoryx context` should be able to include:

- current branch
- changed files
- recent commits
- likely next actions
- possible blockers or unresolved areas

This moves Recoryx from retrieval assistant toward workstream memory.

## Scope

## In Scope

- extend `context` with local git evidence
- add deterministic git fallback data when the assistant is unavailable
- let the assistant synthesize `nextActions` and `blockers`
- surface changed files separately from retrieval-only relevant files
- keep the CLI simple by extending the existing `context` command

## Out Of Scope

- writing to git or changing repo state
- task management or issue tracker integrations
- long-term memory snapshots and historical diffs
- visual graph UI
- background daemons or watchers

## User Experience

Current:

- answer
- relevant files
- relevant notes
- recent files
- connected concepts

Planned:

- answer
- next actions
- blockers
- changed files
- recent commits
- relevant files
- relevant notes
- recent files
- connected concepts

Example:

```text
Context "what was I working on?"

You were refining retrieval and ranking behavior in the search pipeline, with recent work clustered around graph expansion and reranking.

Next Actions
- Compare graph-expanded ranking against reranked output for current queries
- Inspect context command output formatting after adding git-aware fields
- Re-index and rerun context on a recent feature branch

Blockers
- Connected concepts are still tag-frequency based, so concept quality is limited

Changed Files
- src/cli/commands/context-cmd.ts
- src/search/pipeline.ts

Recent Commits
- add context-aware assistant command
- wire graph expansion into retrieval pipeline
```

## Architecture Changes

## 1. Add A Git Evidence Module

Create a small read-only module for collecting local repository activity.

Suggested file:

- `src/git/index.ts`

Responsibilities:

- detect whether the workspace is a git repository
- read current branch
- list changed tracked and untracked files
- read recent commit subjects and metadata

Implementation notes:

- use non-interactive git commands only
- do not mutate git state
- fail gracefully when git is unavailable or the workspace is not a repo

Suggested commands:

- `git rev-parse --abbrev-ref HEAD`
- `git status --porcelain`
- `git log --oneline -n <count>`

## 2. Extend Context Types

Update the context summary contract in `src/context/openai.ts`.

Current fields:

- `answer`
- `relevantFiles`
- `relevantNotes`
- `recentFiles`
- `connectedConcepts`

Add fields:

- `nextActions: string[]`
- `blockers: string[]`
- `changedFiles: string[]`
- `recentCommits: string[]`
- `branchName: string | null`

These fields should be optional at parse time and normalized into safe defaults.

## 3. Add Deterministic Git Fallbacks

The current `context` command already has a deterministic fallback summary when the assistant fails. Extend that fallback so the command still produces useful workstream output without the model.

Fallback behavior:

- `changedFiles` comes from `git status --porcelain`
- `recentCommits` comes from `git log`
- `branchName` comes from `git rev-parse`
- `nextActions` is inferred conservatively from changed files and top retrieved sources
- `blockers` defaults to empty unless a simple heuristic applies

Heuristic examples for `nextActions`:

- if `src/search/` files changed, suggest rerunning search or benchmark commands
- if `src/cli/` changed, suggest validating CLI output
- if notes changed, suggest re-indexing
- if no git changes exist, suggest reviewing top retrieved files

The fallback should be useful, but narrow. It should not pretend to know more than the evidence shows.

## 4. Expand Assistant Prompt Input

Pass git evidence into the assistant payload in addition to retrieval evidence.

Suggested input shape:

```json
{
  "query": "what was I working on?",
  "branchName": "feature/context-memory",
  "changedFiles": ["src/cli/commands/context-cmd.ts"],
  "recentCommits": ["add context-aware assistant command"],
  "recentFiles": ["src/search/pipeline.ts"],
  "connectedConcepts": ["retrieval", "ranking"],
  "retrieved": []
}
```

Prompt update goals:

- keep the assistant grounded in provided evidence only
- have it synthesize next actions from both retrieved content and git activity
- avoid speculative blocker generation when evidence is weak

## 5. Update Context Command Output

Modify `src/cli/commands/context-cmd.ts` to print the new sections.

Suggested display order:

1. answer
2. next actions
3. blockers
4. changed files
5. recent commits
6. relevant files
7. relevant notes
8. recent files
9. connected concepts

This order emphasizes active work before static retrieval context.

## File-Level Plan

## New Files

- `src/git/index.ts`
- optionally `src/git/types.ts` if the shape becomes large, though keeping it in one file is preferable initially

## Updated Files

- `src/context/openai.ts`
- `src/cli/commands/context-cmd.ts`
- `src/types/index.ts` if shared git/context types belong there
- `README.md`
- `PHASES.md`

## Proposed Data Shapes

Git evidence:

```ts
export interface GitContext {
  branchName: string | null;
  changedFiles: string[];
  recentCommits: string[];
}
```

Extended context summary:

```ts
export interface ContextSummary {
  answer: string;
  nextActions: string[];
  blockers: string[];
  changedFiles: string[];
  recentCommits: string[];
  branchName: string | null;
  relevantFiles: string[];
  relevantNotes: string[];
  recentFiles: string[];
  connectedConcepts: string[];
}
```

## Delivery Steps

## Step 1. Git Read Layer

- implement git evidence collection
- normalize outputs into a small stable interface
- handle non-git directories and command failures safely

## Step 2. Context Schema Extension

- extend `ContextSummary`
- extend assistant parsing and defaults
- preserve backward compatibility for missing model fields

## Step 3. Deterministic Fallback Upgrade

- generate changed files and recent commits without the model
- add conservative next-action heuristics

## Step 4. CLI Rendering

- print the new sections cleanly
- omit empty sections
- keep output scannable in the terminal

## Step 5. Documentation

- update README examples
- add Phase 8 entry to roadmap docs
- explain that git metadata is read-only and local

## Validation Plan

## Functional Checks

- run `npm run context`
- run `npm run context -- "what was I working on?"`
- verify behavior inside a git repo with unstaged changes
- verify behavior with no working tree changes
- verify behavior when OpenAI summary generation fails

## Edge Cases

- detached HEAD state
- empty commit history
- workspace that is not a git repo
- changed files outside indexed extensions
- very large change sets

## Success Criteria

- `context` still works when the assistant call fails
- git-aware fields appear when repository data exists
- output clearly distinguishes changed files from retrieved relevant files
- next actions are grounded and not generic
- no repo state is modified during execution

## Risks And Mitigations

## Risk: Generic Or Hallucinated Next Actions

Mitigation:

- keep deterministic heuristics narrow
- remind the model to use only supplied evidence
- prefer empty `blockers` over speculative blockers

## Risk: Noisy Changed Files

Mitigation:

- cap displayed files
- prioritize source files relevant to retrieved results when summarizing
- keep the raw fallback list simple and transparent

## Risk: Output Becoming Too Long

Mitigation:

- omit empty sections
- limit section lengths
- keep `answer` concise and let lists carry detail

## Recommended Follow-On After This Slice

Once git-aware next actions are working, the next two expansions should be:

1. **Connected Concepts v2**
Replace tag-frequency-only concept extraction with graph-backed concept scoring using edge types, co-occurrence, and path signals.

2. **Context Snapshots And Diffs**
Persist periodic context summaries so users can ask what changed since the last session or over a time range.

## Definition Of Done

This phase is complete when:

- Recoryx can read local git evidence safely
- `context` synthesizes active work, not just related material
- users can see what changed and what to do next in one command
- docs describe the new behavior clearly
