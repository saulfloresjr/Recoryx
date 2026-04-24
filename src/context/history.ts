import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ContextSummary } from "./openai.js";

const CURRENT_VERSION = 1;

export interface ContextSnapshot {
  id: string;
  query: string;
  scope: string;
  createdAt: string;
  summary: ContextSummary;
}

interface ContextHistoryStore {
  version: number;
  updatedAt: string;
  snapshots: ContextSnapshot[];
}

export interface ContextSnapshotDiff {
  previousCreatedAt: string;
  branchChanged: { from: string | null; to: string | null } | null;
  newChangedFiles: string[];
  resolvedChangedFiles: string[];
  newCommits: string[];
  addedRelevantFiles: string[];
  removedRelevantFiles: string[];
  addedRelevantNotes: string[];
  removedRelevantNotes: string[];
  addedConcepts: string[];
  removedConcepts: string[];
  addedNextActions: string[];
  removedNextActions: string[];
  addedBlockers: string[];
  removedBlockers: string[];
}

function emptyHistory(): ContextHistoryStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    snapshots: [],
  };
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

function snapshotScope(snapshot: ContextSnapshot): string {
  return snapshot.scope ?? "project";
}

function isResumeQuery(query: string): boolean {
  return /what was i working on|what am i working on|current work|recent work|what changed|what matters right now/i.test(
    normalizeQuery(query)
  );
}

function diffList(current: string[], previous: string[]): {
  added: string[];
  removed: string[];
} {
  const previousSet = new Set(previous);
  const currentSet = new Set(current);

  return {
    added: current.filter((item) => !previousSet.has(item)),
    removed: previous.filter((item) => !currentSet.has(item)),
  };
}

export function createContextSnapshot(
  query: string,
  summary: ContextSummary,
  scope: string
): ContextSnapshot {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    query,
    scope,
    createdAt: new Date().toISOString(),
    summary,
  };
}

export async function loadContextHistory(
  historyPath: string
): Promise<ContextHistoryStore> {
  try {
    const raw = await readFile(historyPath, "utf-8");
    const parsed = JSON.parse(raw) as ContextHistoryStore;
    if (parsed.version !== CURRENT_VERSION || !Array.isArray(parsed.snapshots)) {
      return emptyHistory();
    }

    return parsed;
  } catch {
    return emptyHistory();
  }
}

export async function findLatestContextSnapshot(
  historyPath: string,
  query: string,
  scope: string
): Promise<ContextSnapshot | null> {
  const history = await loadContextHistory(historyPath);
  const normalizedQuery = normalizeQuery(query);

  return (
    history.snapshots.find(
      (snapshot) =>
        normalizeQuery(snapshot.query) === normalizedQuery &&
        snapshotScope(snapshot) === scope
    ) ?? null
  );
}

export async function findMostRecentContextSnapshot(
  historyPath: string,
  scope: string
): Promise<ContextSnapshot | null> {
  const history = await loadContextHistory(historyPath);

  return history.snapshots.find((snapshot) => snapshotScope(snapshot) === scope) ?? null;
}

export async function findResumeContextSnapshot(
  historyPath: string,
  scope: string
): Promise<ContextSnapshot | null> {
  const history = await loadContextHistory(historyPath);
  const scopedSnapshots = history.snapshots.filter(
    (snapshot) => snapshotScope(snapshot) === scope
  );

  return (
    scopedSnapshots.find((snapshot) => isResumeQuery(snapshot.query)) ??
    scopedSnapshots[0] ??
    null
  );
}

export async function saveContextSnapshot(
  historyPath: string,
  snapshot: ContextSnapshot,
  limit: number
): Promise<void> {
  const history = await loadContextHistory(historyPath);
  const nextSnapshots = [snapshot, ...history.snapshots].slice(0, limit);

  await mkdir(dirname(historyPath), { recursive: true });
  await writeFile(
    historyPath,
    JSON.stringify(
      {
        version: CURRENT_VERSION,
        updatedAt: new Date().toISOString(),
        snapshots: nextSnapshots,
      },
      null,
      2
    ),
    "utf-8"
  );
}

export function diffContextSnapshots(
  previous: ContextSnapshot,
  current: ContextSnapshot
): ContextSnapshotDiff {
  const relevantFiles = diffList(
    current.summary.relevantFiles,
    previous.summary.relevantFiles
  );
  const relevantNotes = diffList(
    current.summary.relevantNotes,
    previous.summary.relevantNotes
  );
  const concepts = diffList(
    current.summary.connectedConcepts,
    previous.summary.connectedConcepts
  );
  const nextActions = diffList(
    current.summary.nextActions,
    previous.summary.nextActions
  );
  const blockers = diffList(
    current.summary.blockers,
    previous.summary.blockers
  );
  const changedFiles = diffList(
    current.summary.changedFiles,
    previous.summary.changedFiles
  );

  return {
    previousCreatedAt: previous.createdAt,
    branchChanged:
      previous.summary.branchName !== current.summary.branchName
        ? {
            from: previous.summary.branchName,
            to: current.summary.branchName,
          }
        : null,
    newChangedFiles: changedFiles.added,
    resolvedChangedFiles: changedFiles.removed,
    newCommits: current.summary.recentCommits.filter(
      (commit) => !previous.summary.recentCommits.includes(commit)
    ),
    addedRelevantFiles: relevantFiles.added,
    removedRelevantFiles: relevantFiles.removed,
    addedRelevantNotes: relevantNotes.added,
    removedRelevantNotes: relevantNotes.removed,
    addedConcepts: concepts.added,
    removedConcepts: concepts.removed,
    addedNextActions: nextActions.added,
    removedNextActions: nextActions.removed,
    addedBlockers: blockers.added,
    removedBlockers: blockers.removed,
  };
}

export function hasContextDiff(diff: ContextSnapshotDiff): boolean {
  return Boolean(
    diff.branchChanged ||
      diff.newChangedFiles.length > 0 ||
      diff.resolvedChangedFiles.length > 0 ||
      diff.newCommits.length > 0 ||
      diff.addedRelevantFiles.length > 0 ||
      diff.removedRelevantFiles.length > 0 ||
      diff.addedRelevantNotes.length > 0 ||
      diff.removedRelevantNotes.length > 0 ||
      diff.addedConcepts.length > 0 ||
      diff.removedConcepts.length > 0 ||
      diff.addedNextActions.length > 0 ||
      diff.removedNextActions.length > 0 ||
      diff.addedBlockers.length > 0 ||
      diff.removedBlockers.length > 0
  );
}
