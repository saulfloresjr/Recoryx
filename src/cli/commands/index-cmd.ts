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
import { getCorpusDir, getCorpusPaths, getProjectIgnoredDirs, parseCorpusName } from "../../corpus/index.js";
import { loadConfig } from "../../utils/config.js";
import { chunkDocument, readDocuments, readWorkspaceDocuments } from "../../ingest/index.js";
import { OpenAIEmbedder } from "../../embed/index.js";
import {
  buildAnnIndex,
  buildGraphIndex,
  saveAnnIndex,
  saveGraphIndex,
  saveStore,
} from "../../search/index.js";
import { chunkId } from "../../utils/hash.js";
import type { Chunk, CorpusName, EmbeddedChunk } from "../../types/index.js";

export async function indexCommand(
  corpusInput?: string,
  dirOverride?: string
): Promise<void> {
  const config = loadConfig();
  const corpus = parseCorpusName(corpusInput, "project");
  const sourceDir = dirOverride || getCorpusDir(config, corpus);
  const paths = getCorpusPaths(config, corpus);
  const docs =
    corpus === "core"
      ? await readDocuments(sourceDir, corpus)
      : await readWorkspaceDocuments(sourceDir, getProjectIgnoredDirs(config), corpus);

  console.log();
  console.log(
    chalk.bold.cyan("📂 Indexing corpus: ") +
      chalk.white(corpus) +
      chalk.dim(` from ${sourceDir}`)
  );
  console.log(chalk.dim("─".repeat(60)));

  // Step 1: Read documents
  if (docs.length === 0) {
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
  console.log(chalk.dim(`  Found ${docs.length} document(s)`));

  // Step 2: Chunk documents
  const allChunks: Chunk[] = [];
  for (const doc of docs) {
    const rawChunks = chunkDocument(doc);
    for (const raw of rawChunks) {
      allChunks.push({
        id: chunkId(`${doc.sourceType}:${doc.filePath}`, raw.index),
        text: raw.text,
        source: doc.filePath,
        chunkIndex: raw.index,
        totalChunks: rawChunks.length,
        modifiedAt: doc.modifiedAt,
        tags: doc.tags,
        importance: doc.importance,
        relatedSources: doc.relatedSources,
        sourceType: doc.sourceType,
        corpus: doc.corpus,
      });
    }
  }
  console.log(chalk.dim(`  Created ${allChunks.length} chunk(s)`));

  // Step 3: Generate embeddings
  console.log(
    chalk.dim(`  Generating embeddings with ${config.embeddingModel}...`)
  );
  const embedder = new OpenAIEmbedder(config.apiKey, config.embeddingModel);

  const texts = allChunks.map((c) => c.text);
  const embeddings = await embedder.embedBatch(texts);

  const embeddedChunks: EmbeddedChunk[] = allChunks.map((chunk, i) => ({
    ...chunk,
    embedding: embeddings[i],
    model: config.embeddingModel,
    embeddedAt: new Date().toISOString(),
  }));

  // Step 4: Build ANN index for approximate search
  const annIndex = buildAnnIndex(embeddedChunks, config.annCentroidCount);
  const graphIndex = buildGraphIndex(embeddedChunks, {
    similarityNeighbors: config.graphSimilarityNeighbors,
    similarityThreshold: config.graphSimilarityThreshold,
  });

  // Step 5: Save to store
  await saveStore(paths.storePath, embeddedChunks);
  await saveAnnIndex(paths.annPath, annIndex);
  await saveGraphIndex(paths.graphPath, graphIndex);

  console.log();
  console.log(
    chalk.bold.green("✓ Indexed ") +
      chalk.white(`${embeddedChunks.length} chunks`) +
      chalk.dim(` from ${docs.length} file(s) in ${corpus}`)
  );
  console.log(chalk.dim(`  Store saved to ${paths.storePath}`));
  if (annIndex) {
    console.log(
      chalk.dim(
        `  ANN index saved to ${paths.annPath} (${annIndex.centroidCount} centroids)`
      )
    );
  }
  if (graphIndex) {
    console.log(
      chalk.dim(
        `  Graph index saved to ${paths.graphPath} (${graphIndex.edgeCount} edges)`
      )
    );
  }
  console.log();
}
