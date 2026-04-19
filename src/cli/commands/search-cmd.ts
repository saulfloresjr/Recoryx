/**
 * Search command — query the indexed context.
 *
 * Loads the vector store, embeds the query, and returns
 * the most similar chunks with scores and metadata.
 */

import chalk from "chalk";
import { loadConfig } from "../../utils/config.js";
import {
  loadAnnIndex,
  loadGraphIndex,
  loadStore,
  runSearchPipeline,
} from "../../search/index.js";
import { printResults } from "../../utils/format.js";

export async function searchCommand(
  query: string,
  topK?: number
): Promise<void> {
  const config = loadConfig();
  const k = topK || config.topK;

  // Load the store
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
