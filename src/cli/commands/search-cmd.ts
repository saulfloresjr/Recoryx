/**
 * Search command — query the indexed context.
 *
 * Loads the vector store, embeds the query, and returns
 * the most similar chunks with scores and metadata.
 */

import chalk from "chalk";
import { loadCorpusSearchState, parseCorpusSelection, selectionLabel } from "../../corpus/index.js";
import { loadConfig } from "../../utils/config.js";
import { runSearchPipeline } from "../../search/index.js";
import { printResults } from "../../utils/format.js";

export async function searchCommand(
  query: string,
  topK?: number,
  corpusInput?: string
): Promise<void> {
  const config = loadConfig();
  const k = topK || config.topK;
  const corpus = parseCorpusSelection(corpusInput, "project");

  const { store, annIndex, graphIndex } = await loadCorpusSearchState(config, corpus);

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

  const results = await runSearchPipeline(
    query,
    store,
    annIndex,
    graphIndex,
    config,
    k
  );

  // Display results
  printResults(query, results);
}
