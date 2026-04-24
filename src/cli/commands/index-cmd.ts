/**
 * Index command — the ingestion pipeline.
 *
 * This is the full pipeline from raw files to stored embeddings:
 * 1. Read all supported files from the notes directory
 * 2. Chunk each document into searchable units
 * 3. Generate embeddings for all chunks (batched)
 * 4. Save the embedded chunks to the vector store
 *
 * The output shows clear progress so you know what's happening.
 */

import chalk from "chalk";
import { parseCorpusName } from "../../corpus/index.js";
import { indexCorpus } from "../../indexing/index.js";
import { loadConfig } from "../../utils/config.js";

export async function indexCommand(
  corpusInput?: string,
  dirOverride?: string
): Promise<void> {
  const config = loadConfig();
  const corpus = parseCorpusName(corpusInput, "project");
  const result = await indexCorpus(config, corpus, dirOverride);

  console.log();
  console.log(
    chalk.bold.cyan("📂 Indexing corpus: ") +
      chalk.white(result.corpus) +
      chalk.dim(` from ${result.sourceDir}`)
  );
  console.log(chalk.dim("─".repeat(60)));

  if (result.documentCount === 0) {
    console.log(
      chalk.yellow(
        "  No supported files found in notes or workspace sources"
      )
    );
    console.log(
      chalk.dim("  Add some notes to the directory and try again.\n")
    );
    return;
  }
  console.log(chalk.dim(`  Found ${result.documentCount} document(s)`));
  console.log(chalk.dim(`  Created ${result.chunkCount} chunk(s)`));
  console.log(chalk.dim(`  Generating embeddings with ${config.embeddingModel}...`));

  console.log();
  console.log(
    chalk.bold.green("✓ Indexed ") +
      chalk.white(`${result.chunkCount} chunks`) +
      chalk.dim(` from ${result.documentCount} file(s) in ${result.corpus}`)
  );
  console.log(chalk.dim(`  Store saved to ${result.storePath}`));
  if (result.centroidCount !== null) {
    console.log(
      chalk.dim(
        `  ANN index saved to ${result.annPath} (${result.centroidCount} centroids)`
      )
    );
  }
  if (result.edgeCount !== null) {
    console.log(
      chalk.dim(
        `  Graph index saved to ${result.graphPath} (${result.edgeCount} edges)`
      )
    );
  }
  console.log();
}
