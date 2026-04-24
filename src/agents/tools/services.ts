import { loadCorpusSearchState, parseCorpusName, parseCorpusSelection, selectionLabel } from "../../corpus/index.js";
import {
  diffContextSnapshots,
  findLatestContextSnapshot,
  findResumeContextSnapshot,
} from "../../context/history.js";
import { collectGitContext } from "../../git/index.js";
import { indexCorpus } from "../../indexing/index.js";
import { runSearchPipeline } from "../../search/index.js";
import type { CorpusName, CorpusSelection } from "../../types/index.js";
import { loadConfig } from "../../utils/config.js";

function truncate(text: string, maxLength: number = 220): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}...`;
}

export async function searchContextService(input: {
  query: string;
  corpus?: string;
  topK?: number;
}): Promise<{
  query: string;
  corpus: string;
  resultCount: number;
  metadata: {
    mode: string;
    candidateCount: number;
    totalChunks: number;
    graphApplied: boolean;
    rerankApplied: boolean;
  };
  results: Array<{
    source: string;
    sourceType: string;
    corpus: string;
    chunkIndex: number;
    finalScore: number;
    tags: string[];
    snippet: string;
  }>;
}> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(input.corpus, "project");
  const { store, annIndex, graphIndex } = await loadCorpusSearchState(config, corpus);
  const response = await runSearchPipeline(
    input.query,
    store,
    annIndex,
    graphIndex,
    config,
    input.topK || config.topK
  );

  return {
    query: input.query,
    corpus: selectionLabel(corpus),
    resultCount: response.results.length,
    metadata: {
      mode: response.metadata.mode,
      candidateCount: response.metadata.candidateCount,
      totalChunks: response.metadata.totalChunks,
      graphApplied: response.metadata.graphApplied,
      rerankApplied: response.metadata.rerankApplied,
    },
    results: response.results.map((result) => ({
      source: result.chunk.source,
      sourceType: result.chunk.sourceType,
      corpus: result.chunk.corpus,
      chunkIndex: result.chunk.chunkIndex,
      finalScore: result.finalScore,
      tags: result.chunk.tags,
      snippet: truncate(result.chunk.text),
    })),
  };
}

export async function gitStatusService(): Promise<{
  branchName: string | null;
  changedFiles: string[];
  recentCommits: string[];
}> {
  const config = loadConfig();
  return collectGitContext(config.projectDir);
}

export async function resumeSnapshotService(input: {
  corpus?: string;
}): Promise<{
  corpus: string;
  found: boolean;
  snapshot: null | {
    query: string;
    createdAt: string;
    answer: string;
    nextActions: string[];
    blockers: string[];
    branchName: string | null;
    changedFiles: string[];
    recentCommits: string[];
    relevantFiles: string[];
    relevantNotes: string[];
    recentFiles: string[];
    connectedConcepts: string[];
  };
}> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(input.corpus, "project");
  const snapshot = await findResumeContextSnapshot(
    config.contextHistoryPath,
    selectionLabel(corpus)
  );

  if (!snapshot) {
    return {
      corpus: selectionLabel(corpus),
      found: false,
      snapshot: null,
    };
  }

  return {
    corpus: selectionLabel(corpus),
    found: true,
    snapshot: {
      query: snapshot.query,
      createdAt: snapshot.createdAt,
      answer: snapshot.summary.answer,
      nextActions: snapshot.summary.nextActions,
      blockers: snapshot.summary.blockers,
      branchName: snapshot.summary.branchName,
      changedFiles: snapshot.summary.changedFiles,
      recentCommits: snapshot.summary.recentCommits,
      relevantFiles: snapshot.summary.relevantFiles,
      relevantNotes: snapshot.summary.relevantNotes,
      recentFiles: snapshot.summary.recentFiles,
      connectedConcepts: snapshot.summary.connectedConcepts,
    },
  };
}

export async function chunksService(input: {
  corpus?: string;
  source?: string;
  limit?: number;
  textLength?: number;
}): Promise<{
  corpus: string;
  count: number;
  chunks: Array<{
    source: string;
    sourceType: string;
    corpus: string;
    chunkIndex: number;
    totalChunks: number;
    modifiedAt: string;
    tags: string[];
    snippet: string;
  }>;
}> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(input.corpus, "project");
  const { store } = await loadCorpusSearchState(config, corpus);
  const filter = input.source?.trim().toLowerCase();
  const filtered = filter
    ? store.chunks.filter((chunk) => chunk.source.toLowerCase().includes(filter))
    : store.chunks;
  const visible = filtered.slice(0, input.limit && input.limit > 0 ? input.limit : filtered.length);

  return {
    corpus: selectionLabel(corpus),
    count: visible.length,
    chunks: visible.map((chunk) => ({
      source: chunk.source,
      sourceType: chunk.sourceType,
      corpus: chunk.corpus,
      chunkIndex: chunk.chunkIndex,
      totalChunks: chunk.totalChunks,
      modifiedAt: chunk.modifiedAt,
      tags: chunk.tags,
      snippet: truncate(chunk.text, input.textLength || 180),
    })),
  };
}

export async function indexCorpusService(input: {
  corpus?: string;
  dir?: string;
}): Promise<{
  corpus: string;
  sourceDir: string;
  documentCount: number;
  chunkCount: number;
  storePath: string;
  annPath: string;
  graphPath: string;
}> {
  const config = loadConfig();
  const corpus = parseCorpusName(input.corpus, "project");
  const result = await indexCorpus(config, corpus, input.dir);

  return {
    corpus: result.corpus,
    sourceDir: result.sourceDir,
    documentCount: result.documentCount,
    chunkCount: result.chunkCount,
    storePath: result.storePath,
    annPath: result.annPath,
    graphPath: result.graphPath,
  };
}

export async function snapshotDiffService(input: {
  query: string;
  corpus?: string;
}): Promise<{
  corpus: string;
  found: boolean;
  previousCreatedAt: string | null;
  branchChanged: { from: string | null; to: string | null } | null;
  newChangedFiles: string[];
  resolvedChangedFiles: string[];
  newCommits: string[];
  addedRelevantFiles: string[];
  addedRelevantNotes: string[];
  addedConcepts: string[];
  addedNextActions: string[];
}> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(input.corpus, "project");
  const scope = selectionLabel(corpus);
  const snapshot = await findLatestContextSnapshot(config.contextHistoryPath, input.query, scope);
  const resumeSnapshot = await findResumeContextSnapshot(config.contextHistoryPath, scope);

  if (!snapshot || !resumeSnapshot || snapshot.id === resumeSnapshot.id) {
    return {
      corpus: scope,
      found: false,
      previousCreatedAt: null,
      branchChanged: null,
      newChangedFiles: [],
      resolvedChangedFiles: [],
      newCommits: [],
      addedRelevantFiles: [],
      addedRelevantNotes: [],
      addedConcepts: [],
      addedNextActions: [],
    };
  }

  const diff = diffContextSnapshots(snapshot, resumeSnapshot);

  return {
    corpus: scope,
    found: true,
    previousCreatedAt: diff.previousCreatedAt,
    branchChanged: diff.branchChanged,
    newChangedFiles: diff.newChangedFiles,
    resolvedChangedFiles: diff.resolvedChangedFiles,
    newCommits: diff.newCommits,
    addedRelevantFiles: diff.addedRelevantFiles,
    addedRelevantNotes: diff.addedRelevantNotes,
    addedConcepts: diff.addedConcepts,
    addedNextActions: diff.addedNextActions,
  };
}
