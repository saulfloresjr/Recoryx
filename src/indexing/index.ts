import { getCorpusDir, getCorpusPaths, getProjectIgnoredDirs } from "../corpus/index.js";
import { OpenAIEmbedder } from "../embed/index.js";
import { chunkDocument, readDocuments, readWorkspaceDocuments } from "../ingest/index.js";
import {
  buildAnnIndex,
  buildGraphIndex,
  saveAnnIndex,
  saveGraphIndex,
  saveStore,
} from "../search/index.js";
import type { Chunk, CorpusName, EmbeddedChunk, RecoryxConfig } from "../types/index.js";
import { chunkId } from "../utils/hash.js";

export interface IndexCorpusResult {
  corpus: CorpusName;
  sourceDir: string;
  documentCount: number;
  chunkCount: number;
  storePath: string;
  annPath: string;
  graphPath: string;
  centroidCount: number | null;
  edgeCount: number | null;
}

export async function indexCorpus(
  config: RecoryxConfig,
  corpus: CorpusName,
  dirOverride?: string
): Promise<IndexCorpusResult> {
  const sourceDir = dirOverride || getCorpusDir(config, corpus);
  const paths = getCorpusPaths(config, corpus);
  const docs =
    corpus === "core"
      ? await readDocuments(sourceDir, corpus)
      : await readWorkspaceDocuments(sourceDir, getProjectIgnoredDirs(config), corpus);

  if (docs.length === 0) {
    return {
      corpus,
      sourceDir,
      documentCount: 0,
      chunkCount: 0,
      storePath: paths.storePath,
      annPath: paths.annPath,
      graphPath: paths.graphPath,
      centroidCount: null,
      edgeCount: null,
    };
  }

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

  const embedder = new OpenAIEmbedder(config.apiKey, config.embeddingModel);
  const embeddings = await embedder.embedBatch(allChunks.map((chunk) => chunk.text));
  const embeddedChunks: EmbeddedChunk[] = allChunks.map((chunk, index) => ({
    ...chunk,
    embedding: embeddings[index],
    model: config.embeddingModel,
    embeddedAt: new Date().toISOString(),
  }));

  const annIndex = buildAnnIndex(embeddedChunks, config.annCentroidCount);
  const graphIndex = buildGraphIndex(embeddedChunks, {
    similarityNeighbors: config.graphSimilarityNeighbors,
    similarityThreshold: config.graphSimilarityThreshold,
  });

  await saveStore(paths.storePath, embeddedChunks);
  await saveAnnIndex(paths.annPath, annIndex);
  await saveGraphIndex(paths.graphPath, graphIndex);

  return {
    corpus,
    sourceDir,
    documentCount: docs.length,
    chunkCount: embeddedChunks.length,
    storePath: paths.storePath,
    annPath: paths.annPath,
    graphPath: paths.graphPath,
    centroidCount: annIndex?.centroidCount ?? null,
    edgeCount: graphIndex?.edgeCount ?? null,
  };
}
