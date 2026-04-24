import chalk from "chalk";
import { loadCorpusSearchState, parseCorpusSelection, selectionLabel } from "../../corpus/index.js";
import {
  createContextSnapshot,
  diffContextSnapshots,
  findLatestContextSnapshot,
  hasContextDiff,
  saveContextSnapshot,
  type ContextSnapshotDiff,
} from "../../context/history.js";
import { OpenAIContextAssistant } from "../../context/index.js";
import { collectGitContext } from "../../git/index.js";
import { runSearchPipeline } from "../../search/index.js";
import type { ContextSummary } from "../../context/index.js";
import type {
  CorpusSelection,
  EmbeddedChunk,
  GitContext,
  GraphIndex,
  SearchResult,
} from "../../types/index.js";
import { loadConfig } from "../../utils/config.js";

const CONCEPT_STOP_WORDS = new Set([
  "and",
  "app",
  "cli",
  "cmd",
  "commands",
  "context",
  "data",
  "dist",
  "docs",
  "file",
  "files",
  "git",
  "index",
  "json",
  "js",
  "jsx",
  "md",
  "notes",
  "openai",
  "package",
  "phase",
  "phases",
  "readme",
  "repo",
  "src",
  "test",
  "ts",
  "tsx",
  "txt",
  "types",
  "workspace",
]);

interface ContextCommandOptions {
  corpus?: string;
  sinceLast?: boolean;
  saveSnapshot?: boolean;
}

function isWorkRecoveryQuery(query: string): boolean {
  return /what was i working on|what am i working on|current work|recent work|what changed/i.test(
    query.trim().toLowerCase()
  );
}

function uniqueSources(results: SearchResult[], sourceType: "note" | "workspace"): string[] {
  return [...new Set(
    results
      .filter((result) => result.chunk.sourceType === sourceType)
      .map((result) => result.chunk.source)
  )];
}

function recentWorkspaceFilesFromResults(results: SearchResult[]): string[] {
  const latestBySource = new Map<
    string,
    { source: string; modifiedAt: string; sourceType: "note" | "workspace" }
  >();

  for (const result of results) {
    const current = latestBySource.get(result.chunk.source);
    if (
      !current ||
      new Date(result.chunk.modifiedAt).getTime() >
        new Date(current.modifiedAt).getTime()
    ) {
      latestBySource.set(result.chunk.source, {
        source: result.chunk.source,
        modifiedAt: result.chunk.modifiedAt,
        sourceType: result.chunk.sourceType,
      });
    }
  }

  return [...latestBySource.values()]
    .filter((entry) => entry.sourceType === "workspace")
    .sort(
      (a, b) =>
        new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    )
    .slice(0, 5)
    .map((entry) => entry.source);
}

function recentWorkspaceFilesFromStore(chunks: EmbeddedChunk[]): string[] {
  const latestBySource = new Map<
    string,
    { source: string; modifiedAt: string; sourceType: "note" | "workspace" }
  >();

  for (const chunk of chunks) {
    const current = latestBySource.get(chunk.source);
    if (
      !current ||
      new Date(chunk.modifiedAt).getTime() > new Date(current.modifiedAt).getTime()
    ) {
      latestBySource.set(chunk.source, {
        source: chunk.source,
        modifiedAt: chunk.modifiedAt,
        sourceType: chunk.sourceType,
      });
    }
  }

  return [...latestBySource.values()]
    .filter((entry) => entry.sourceType === "workspace")
    .sort(
      (a, b) =>
        new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
    )
    .slice(0, 5)
    .map((entry) => entry.source);
}

function normalizeConcept(raw: string): string | null {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.length < 3) return null;
  if (CONCEPT_STOP_WORDS.has(normalized)) return null;
  if (/^\d+$/.test(normalized)) return null;
  return normalized;
}

function sourceConceptTokens(source: string): string[] {
  return source
    .split(/[\/._\-\s]+/)
    .map(normalizeConcept)
    .filter((token): token is string => token !== null);
}

function edgeConceptWeight(type: "context" | "similarity" | "manual"): number {
  switch (type) {
    case "manual":
      return 1.2;
    case "similarity":
      return 0.9;
    case "context":
    default:
      return 0.6;
  }
}

function connectedConcepts(
  results: SearchResult[],
  chunks: EmbeddedChunk[],
  graph: GraphIndex | null
): string[] {
  const scores = new Map<string, number>();
  const sourcesByConcept = new Map<string, Set<string>>();
  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));

  function addConcepts(concepts: string[], weight: number, source: string): void {
    for (const rawConcept of concepts) {
      const concept = normalizeConcept(rawConcept);
      if (!concept) continue;
      scores.set(concept, (scores.get(concept) ?? 0) + weight);
      const sources = sourcesByConcept.get(concept) ?? new Set<string>();
      sources.add(source);
      sourcesByConcept.set(concept, sources);
    }
  }

  for (const result of results) {
    const directWeight = Math.max(result.finalScore, result.score, 0.1);
    addConcepts(result.chunk.tags, directWeight * 2, result.chunk.source);
    addConcepts(sourceConceptTokens(result.chunk.source), directWeight * 0.8, result.chunk.source);
  }

  if (graph) {
    for (const result of results.slice(0, 3)) {
      const neighbors = (graph.adjacency[result.chunk.id] ?? []).slice(0, 3);
      for (const neighbor of neighbors) {
        const neighborChunk = chunkById.get(neighbor.targetId);
        if (!neighborChunk) continue;

        const neighborWeight =
          Math.max(result.finalScore, result.score, 0.1) *
          neighbor.weight *
          edgeConceptWeight(neighbor.type);

        addConcepts(neighborChunk.tags, neighborWeight, neighborChunk.source);
        addConcepts(
          sourceConceptTokens(neighborChunk.source),
          neighborWeight * 0.5,
          neighborChunk.source
        );
      }
    }
  }

  return [...scores.entries()]
    .map(([concept, score]) => ({
      concept,
      score: score + ((sourcesByConcept.get(concept)?.size ?? 0) - 1) * 0.35,
      sourceCount: sourcesByConcept.get(concept)?.size ?? 0,
    }))
    .sort((a, b) => b.score - a.score || b.sourceCount - a.sourceCount || a.concept.localeCompare(b.concept))
    .slice(0, 5)
    .map(({ concept }) => concept);
}

function summarizeCommitSubjects(commits: string[]): string[] {
  return commits
    .map((commit) => commit.replace(/^[a-f0-9]+\s+/i, "").trim())
    .filter(Boolean);
}

function joinList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function inferAnswer(query: string, results: SearchResult[], git: GitContext): string {
  const commitSubjects = summarizeCommitSubjects(git.recentCommits).slice(0, 3);
  const changedFiles = git.changedFiles.slice(0, 3);
  const noteSources = uniqueSources(results, "note").slice(0, 2);
  const branchPrefix = git.branchName ? `On ${git.branchName}, ` : "Recently, ";

  if (isWorkRecoveryQuery(query)) {
    if (commitSubjects.length > 0) {
      const noteSuffix =
        noteSources.length > 0
          ? ` Indexed notes still cluster around ${joinList(noteSources)}.`
          : "";
      const changeSuffix =
        changedFiles.length > 0
          ? ` Active uncommitted changes are in ${joinList(changedFiles)}.`
          : "";

      return `${branchPrefix}you were recently working on ${joinList(commitSubjects)}.${changeSuffix}${noteSuffix}`;
    }

    if (changedFiles.length > 0) {
      return `${branchPrefix}you were actively editing ${joinList(changedFiles)}.`;
    }
  }

  if (changedFiles.length > 0) {
    return `${branchPrefix}your active changes are centered on ${joinList(changedFiles)}.`;
  }

  if (results.length > 0) {
    return `The strongest current context is around ${results[0].chunk.source}, with nearby supporting material in the retrieved results.`;
  }

  return "No relevant context found.";
}

function fallbackSummary(
  query: string,
  results: SearchResult[],
  recentFiles: string[],
  git: GitContext,
  chunks: EmbeddedChunk[],
  graph: GraphIndex | null
): ContextSummary {
  return {
    answer: inferAnswer(query, results, git),
    nextActions: inferNextActions(results, recentFiles, git),
    blockers: inferBlockers(results, git),
    changedFiles: git.changedFiles.slice(0, 8),
    recentCommits: git.recentCommits.slice(0, 5),
    branchName: git.branchName,
    relevantFiles: uniqueSources(results, "workspace").slice(0, 5),
    relevantNotes: uniqueSources(results, "note").slice(0, 5),
    recentFiles,
    connectedConcepts: connectedConcepts(results, chunks, graph),
  };
}

function addAction(actions: string[], action: string): void {
  if (!actions.includes(action)) {
    actions.push(action);
  }
}

function mergeUnique(primary: string[], secondary: string[], limit: number): string[] {
  const merged: string[] = [];

  for (const item of [...primary, ...secondary]) {
    if (!item || merged.includes(item)) continue;
    merged.push(item);
    if (merged.length >= limit) break;
  }

  return merged;
}

function inferNextActions(
  results: SearchResult[],
  recentFiles: string[],
  git: GitContext
): string[] {
  const actions: string[] = [];
  const changedFiles = git.changedFiles;
  const topResult = results[0]?.chunk.source;

  if (changedFiles.some((file) => file.startsWith("src/search/"))) {
    addAction(actions, "Run search or context queries against the updated retrieval code.");
  }

  if (changedFiles.some((file) => file.startsWith("src/cli/"))) {
    addAction(actions, "Validate the CLI output for the files you just changed.");
  }

  if (changedFiles.some((file) => file.startsWith("data/notes/"))) {
    addAction(actions, "Re-index the notes so the latest content is reflected in retrieval.");
  }

  if (topResult) {
    addAction(actions, `Open ${topResult} and continue from the strongest retrieved context.`);
  }

  if (actions.length === 0 && recentFiles.length > 0) {
    addAction(actions, `Review ${recentFiles[0]} to reconnect with the most recent workspace activity.`);
  }

  if (actions.length === 0 && git.recentCommits.length > 0) {
    addAction(actions, "Review the latest commit history to recover the active workstream.");
  }

  return actions.slice(0, 3);
}

function inferBlockers(results: SearchResult[], git: GitContext): string[] {
  if (git.changedFiles.length > 0 && results.length === 0) {
    return [
      "Current git changes are present, but this query did not retrieve matching indexed context. Re-index if the files changed recently.",
    ];
  }

  return [];
}

function printValue(label: string, value: string | null): void {
  if (!value) return;

  console.log(chalk.bold.cyan(label));
  console.log(`  ${value}`);
  console.log();
}

function printList(label: string, items: string[]): void {
  if (items.length === 0) return;

  console.log(chalk.bold.cyan(label));
  for (const item of items) {
    console.log(`  - ${item}`);
  }
  console.log();
}

function printSnapshotDiff(diff: ContextSnapshotDiff): void {
  console.log(chalk.bold.cyan("Changes Since Last Snapshot") + chalk.dim(` (${diff.previousCreatedAt})`));

  if (!hasContextDiff(diff)) {
    console.log("  No major changes since the previous saved snapshot.");
    console.log();
    return;
  }

  if (diff.branchChanged) {
    console.log(
      `  Branch: ${diff.branchChanged.from ?? "none"} -> ${diff.branchChanged.to ?? "none"}`
    );
  }

  const sections: Array<{ label: string; items: string[] }> = [
    { label: "New Commits", items: diff.newCommits },
    { label: "New Changed Files", items: diff.newChangedFiles },
    { label: "Resolved Changed Files", items: diff.resolvedChangedFiles },
    { label: "Added Relevant Files", items: diff.addedRelevantFiles },
    { label: "Removed Relevant Files", items: diff.removedRelevantFiles },
    { label: "Added Relevant Notes", items: diff.addedRelevantNotes },
    { label: "Removed Relevant Notes", items: diff.removedRelevantNotes },
    { label: "Added Concepts", items: diff.addedConcepts },
    { label: "Removed Concepts", items: diff.removedConcepts },
    { label: "Added Next Actions", items: diff.addedNextActions },
    { label: "Removed Next Actions", items: diff.removedNextActions },
    { label: "Added Blockers", items: diff.addedBlockers },
    { label: "Removed Blockers", items: diff.removedBlockers },
  ];

  for (const section of sections) {
    if (section.items.length === 0) continue;
    console.log(chalk.dim(`  ${section.label}`));
    for (const item of section.items) {
      console.log(`    - ${item}`);
    }
  }

  console.log();
}

function selectAnswer(
  query: string,
  deterministicAnswer: string,
  modelAnswer: string,
  git: GitContext
): string {
  if (
    isWorkRecoveryQuery(query) &&
    (git.changedFiles.length > 0 || git.recentCommits.length > 0)
  ) {
    return deterministicAnswer;
  }

  return modelAnswer || deterministicAnswer;
}

export async function contextCommand(
  query?: string,
  options: ContextCommandOptions = {}
): Promise<void> {
  const config = loadConfig();
  const prompt = query || "what was I working on?";
  const corpus = parseCorpusSelection(options.corpus, "project");
  const shouldSaveSnapshot = options.saveSnapshot ?? true;
  const previousSnapshot = options.sinceLast
    ? await findLatestContextSnapshot(config.contextHistoryPath, prompt, selectionLabel(corpus))
    : null;

  const { store, annIndex, graphIndex } = await loadCorpusSearchState(config, corpus);
  const gitContext = await collectGitContext(config.projectDir);

  if (store.chunks.length === 0) {
    console.log();
    console.log(
      chalk.yellow("  No indexed context found. Run ") +
        chalk.cyan(`recoryx index ${selectionLabel(corpus === "all" ? "project" : corpus)}`) +
        chalk.yellow(" first.")
    );
    console.log();
    return;
  }

  const response = await runSearchPipeline(
    prompt,
    store,
    annIndex,
    graphIndex,
    config,
    config.contextTopK
  );

  const deterministicSummary = fallbackSummary(
    prompt,
    response.results,
    recentWorkspaceFilesFromStore(store.chunks),
    gitContext,
    store.chunks,
    graphIndex
  );
  let summary = deterministicSummary;

  try {
    const assistant = new OpenAIContextAssistant(
      config.apiKey,
      config.assistantModel
    );
    summary = await assistant.summarize({
      query: prompt,
      branchName: deterministicSummary.branchName,
      changedFiles: deterministicSummary.changedFiles,
      recentCommits: deterministicSummary.recentCommits,
      results: response.results,
      recentFiles: deterministicSummary.recentFiles,
      connectedConcepts: deterministicSummary.connectedConcepts,
    });
  } catch {
    summary = deterministicSummary;
  }

  summary = {
    ...summary,
    answer: selectAnswer(prompt, deterministicSummary.answer, summary.answer, gitContext),
    nextActions: mergeUnique(deterministicSummary.nextActions, summary.nextActions, 3),
    blockers:
      summary.blockers.length > 0
        ? summary.blockers
        : deterministicSummary.blockers,
    changedFiles: deterministicSummary.changedFiles,
    recentCommits: deterministicSummary.recentCommits,
    branchName: deterministicSummary.branchName,
    relevantFiles: deterministicSummary.relevantFiles,
    relevantNotes: deterministicSummary.relevantNotes,
    recentFiles: deterministicSummary.recentFiles,
    connectedConcepts: mergeUnique(
      deterministicSummary.connectedConcepts,
      summary.connectedConcepts,
      5
    ),
  };

  console.log();
  console.log(
    chalk.bold.cyan("🧭 Context") +
      chalk.white(` "${prompt}"`) +
      chalk.dim(` [${selectionLabel(corpus)}]`)
  );
  console.log(chalk.dim("─".repeat(60)));
  console.log(`  ${summary.answer}`);
  console.log();

  const currentSnapshot = createContextSnapshot(prompt, summary, selectionLabel(corpus));

  if (options.sinceLast && previousSnapshot) {
    printSnapshotDiff(diffContextSnapshots(previousSnapshot, currentSnapshot));
  } else if (options.sinceLast) {
    console.log(chalk.bold.cyan("Changes Since Last Snapshot"));
    console.log("  No previous snapshot found for this query.");
    console.log();
  }

  printList("Next Actions", summary.nextActions);
  printList("Blockers", summary.blockers);
  printValue("Branch", summary.branchName);
  printList("Changed Files", summary.changedFiles);
  printList("Recent Commits", summary.recentCommits);
  printList("Relevant Files", summary.relevantFiles);
  printList("Relevant Notes", summary.relevantNotes);
  printList("Recent Files", summary.recentFiles);
  printList("Connected Concepts", summary.connectedConcepts);

  if (shouldSaveSnapshot) {
    await saveContextSnapshot(
      config.contextHistoryPath,
      currentSnapshot,
      config.contextHistoryLimit
    );
  }
}
