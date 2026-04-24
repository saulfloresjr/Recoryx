import { isAbsolute, relative } from "node:path";
import {
  loadAnnIndex,
  loadGraphIndex,
  loadStore,
} from "../search/index.js";
import type {
  AnnIndex,
  CorpusName,
  CorpusSelection,
  GraphIndex,
  RecoryxConfig,
  VectorStore,
} from "../types/index.js";

const CORPUS_NAMES: CorpusName[] = ["core", "project"];
const CORPUS_SELECTIONS: CorpusSelection[] = ["core", "project", "all"];

function emptyStore(): VectorStore {
  return {
    version: 4,
    updatedAt: new Date().toISOString(),
    chunkCount: 0,
    chunks: [],
  };
}

function isInside(baseDir: string, targetDir: string): string | null {
  const relativePath = relative(baseDir, targetDir);
  if (!relativePath) return ".";
  if (relativePath.startsWith("..") || isAbsolute(relativePath)) {
    return null;
  }

  return relativePath;
}

export function parseCorpusName(value: string | undefined, fallback: CorpusName = "project"): CorpusName {
  if (!value) return fallback;
  if ((CORPUS_NAMES as string[]).includes(value)) {
    return value as CorpusName;
  }

  throw new Error(`Invalid corpus "${value}". Expected one of: ${CORPUS_NAMES.join(", ")}.`);
}

export function parseCorpusSelection(
  value: string | undefined,
  fallback: CorpusSelection = "project"
): CorpusSelection {
  if (!value) return fallback;
  if ((CORPUS_SELECTIONS as string[]).includes(value)) {
    return value as CorpusSelection;
  }

  throw new Error(
    `Invalid corpus selection "${value}". Expected one of: ${CORPUS_SELECTIONS.join(", ")}.`
  );
}

export function getCorpusDir(config: RecoryxConfig, corpus: CorpusName): string {
  return corpus === "core" ? config.coreDir : config.projectDir;
}

export function getCorpusPaths(config: RecoryxConfig, corpus: CorpusName): {
  storePath: string;
  annPath: string;
  graphPath: string;
} {
  if (corpus === "core") {
    return {
      storePath: config.coreStorePath,
      annPath: config.coreAnnPath,
      graphPath: config.coreGraphPath,
    };
  }

  return {
    storePath: config.projectStorePath,
    annPath: config.projectAnnPath,
    graphPath: config.projectGraphPath,
  };
}

export function getProjectIgnoredDirs(config: RecoryxConfig): string[] {
  const coreRelativePath = isInside(config.projectDir, config.coreDir);
  if (!coreRelativePath || coreRelativePath === ".") {
    return [];
  }

  return [coreRelativePath];
}

function mergeStores(stores: VectorStore[]): VectorStore {
  const chunks = stores.flatMap((store) => store.chunks);
  const updatedAt = stores
    .map((store) => store.updatedAt)
    .sort((a, b) => b.localeCompare(a))[0] ?? new Date().toISOString();

  return {
    version: stores[0]?.version ?? 4,
    updatedAt,
    chunkCount: chunks.length,
    chunks,
  };
}

function mergeGraphs(graphs: Array<GraphIndex | null>): GraphIndex | null {
  const presentGraphs = graphs.filter((graph): graph is GraphIndex => graph !== null);
  if (presentGraphs.length === 0) return null;

  const adjacency: Record<string, GraphIndex["adjacency"][string]> = {};
  const nodeIds = new Set<string>();
  let edgeCount = 0;

  for (const graph of presentGraphs) {
    for (const [sourceId, edges] of Object.entries(graph.adjacency)) {
      adjacency[sourceId] = edges;
      nodeIds.add(sourceId);
      for (const edge of edges) {
        nodeIds.add(edge.targetId);
      }
      edgeCount += edges.length;
    }
  }

  return {
    version: presentGraphs[0].version,
    builtAt: presentGraphs
      .map((graph) => graph.builtAt)
      .sort((a, b) => b.localeCompare(a))[0] ?? new Date().toISOString(),
    nodeCount: nodeIds.size,
    edgeCount,
    adjacency,
  };
}

export async function loadCorpusSearchState(
  config: RecoryxConfig,
  selection: CorpusSelection
): Promise<{
  store: VectorStore;
  annIndex: AnnIndex | null;
  graphIndex: GraphIndex | null;
}> {
  if (selection === "all") {
    const [coreStore, projectStore, coreGraph, projectGraph] = await Promise.all([
      loadStore(config.coreStorePath),
      loadStore(config.projectStorePath),
      loadGraphIndex(config.coreGraphPath),
      loadGraphIndex(config.projectGraphPath),
    ]);

    return {
      store: mergeStores([projectStore, coreStore]),
      annIndex: null,
      graphIndex: mergeGraphs([projectGraph, coreGraph]),
    };
  }

  const paths = getCorpusPaths(config, selection);
  const [store, annIndex, graphIndex] = await Promise.all([
    loadStore(paths.storePath),
    loadAnnIndex(paths.annPath),
    loadGraphIndex(paths.graphPath),
  ]);

  return {
    store,
    annIndex,
    graphIndex,
  };
}

export function selectionLabel(selection: CorpusSelection): string {
  return selection;
}
