import chalk from "chalk";
import { OpenAIContextAssistant } from "../../context/index.js";
import {
  loadAnnIndex,
  loadGraphIndex,
  loadStore,
  runSearchPipeline,
} from "../../search/index.js";
import type { ContextSummary } from "../../context/index.js";
import type { EmbeddedChunk, SearchResult } from "../../types/index.js";
import { loadConfig } from "../../utils/config.js";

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

function connectedConcepts(results: SearchResult[]): string[] {
  const counts = new Map<string, number>();

  for (const result of results) {
    for (const tag of result.chunk.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);
}

function fallbackSummary(
  results: SearchResult[],
  recentFiles: string[]
): ContextSummary {
  return {
    answer:
      results.length > 0
        ? `The strongest current context is around ${results[0].chunk.source}, with nearby supporting material in the retrieved results.`
        : "No relevant context found.",
    relevantFiles: uniqueSources(results, "workspace").slice(0, 5),
    relevantNotes: uniqueSources(results, "note").slice(0, 5),
    recentFiles,
    connectedConcepts: connectedConcepts(results),
  };
}

function printList(label: string, items: string[]): void {
  if (items.length === 0) return;

  console.log(chalk.bold.cyan(label));
  for (const item of items) {
    console.log(`  - ${item}`);
  }
  console.log();
}

export async function contextCommand(query?: string): Promise<void> {
  const config = loadConfig();
  const prompt = query || "what was I working on?";

  const store = await loadStore(config.storePath);
  const annIndex = await loadAnnIndex(config.annPath);
  const graphIndex = await loadGraphIndex(config.graphPath);

  if (store.chunks.length === 0) {
    console.log();
    console.log(
      chalk.yellow("  No indexed context found. Run ") +
        chalk.cyan("recoryx index") +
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
    response.results,
    recentWorkspaceFilesFromStore(store.chunks)
  );
  let summary = deterministicSummary;

  try {
    const assistant = new OpenAIContextAssistant(
      config.apiKey,
      config.assistantModel
    );
    summary = await assistant.summarize({
      query: prompt,
      results: response.results,
      recentFiles: deterministicSummary.recentFiles,
      connectedConcepts: deterministicSummary.connectedConcepts,
    });
  } catch {
    summary = deterministicSummary;
  }

  summary = {
    ...summary,
    relevantFiles:
      summary.relevantFiles.length > 0
        ? summary.relevantFiles
        : deterministicSummary.relevantFiles,
    relevantNotes:
      summary.relevantNotes.length > 0
        ? summary.relevantNotes
        : deterministicSummary.relevantNotes,
    recentFiles:
      summary.recentFiles.length > 0
        ? summary.recentFiles
        : deterministicSummary.recentFiles,
    connectedConcepts:
      summary.connectedConcepts.length > 0
        ? summary.connectedConcepts
        : deterministicSummary.connectedConcepts,
  };

  console.log();
  console.log(chalk.bold.cyan("🧭 Context") + chalk.white(` "${prompt}"`));
  console.log(chalk.dim("─".repeat(60)));
  console.log(`  ${summary.answer}`);
  console.log();

  printList("Relevant Files", summary.relevantFiles);
  printList("Relevant Notes", summary.relevantNotes);
  printList("Recent Files", summary.recentFiles);
  printList("Connected Concepts", summary.connectedConcepts);
}
