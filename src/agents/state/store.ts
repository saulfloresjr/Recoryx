import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const CURRENT_VERSION = 1;

export type WorkflowType = "resume";
export type WorkflowStatus = "running" | "completed" | "failed";

export interface WorkflowRun {
  id: string;
  workflowType: WorkflowType;
  status: WorkflowStatus;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  currentNode: string | null;
  input: {
    corpus: string;
  };
  outputSummary: {
    answer: string;
    nextActions: string[];
    focusFiles: string[];
  } | null;
  error: string | null;
}

interface WorkflowStore {
  version: number;
  updatedAt: string;
  runs: WorkflowRun[];
}

function emptyStore(): WorkflowStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    runs: [],
  };
}

async function loadWorkflowStore(path: string): Promise<WorkflowStore> {
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as WorkflowStore;
    if (parsed.version !== CURRENT_VERSION || !Array.isArray(parsed.runs)) {
      return emptyStore();
    }

    return parsed;
  } catch {
    return emptyStore();
  }
}

async function saveWorkflowStore(path: string, store: WorkflowStore): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(store, null, 2), "utf-8");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createWorkflowRun(
  workflowStatePath: string,
  input: {
    workflowType: WorkflowType;
    corpus: string;
  }
): Promise<WorkflowRun> {
  const store = await loadWorkflowStore(workflowStatePath);
  const now = new Date().toISOString();
  const run: WorkflowRun = {
    id: createId(),
    workflowType: input.workflowType,
    status: "running",
    startedAt: now,
    updatedAt: now,
    completedAt: null,
    currentNode: null,
    input: {
      corpus: input.corpus,
    },
    outputSummary: null,
    error: null,
  };

  await saveWorkflowStore(workflowStatePath, {
    version: CURRENT_VERSION,
    updatedAt: now,
    runs: [run, ...store.runs],
  });

  return run;
}

export async function updateWorkflowRun(
  workflowStatePath: string,
  runId: string,
  patch: Partial<WorkflowRun>
): Promise<WorkflowRun> {
  const store = await loadWorkflowStore(workflowStatePath);
  const run = store.runs.find((entry) => entry.id === runId);
  if (!run) {
    throw new Error(`Workflow run ${runId} was not found.`);
  }

  Object.assign(run, patch, { updatedAt: new Date().toISOString() });

  await saveWorkflowStore(workflowStatePath, {
    version: CURRENT_VERSION,
    updatedAt: run.updatedAt,
    runs: store.runs,
  });

  return run;
}

export async function listWorkflowRuns(
  workflowStatePath: string,
  workflowType?: WorkflowType
): Promise<WorkflowRun[]> {
  const store = await loadWorkflowStore(workflowStatePath);
  return workflowType
    ? store.runs.filter((run) => run.workflowType === workflowType)
    : store.runs;
}

export async function getWorkflowRun(
  workflowStatePath: string,
  runId: string
): Promise<WorkflowRun | null> {
  const store = await loadWorkflowStore(workflowStatePath);
  return store.runs.find((run) => run.id === runId) ?? null;
}
