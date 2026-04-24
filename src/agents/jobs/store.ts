import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { indexCorpus } from "../../indexing/index.js";
import type { CorpusName, RecoryxConfig } from "../../types/index.js";

const CURRENT_VERSION = 1;

export type JobAction = "index_corpus";
export type JobStatus = "queued" | "running" | "completed" | "failed";

export interface JobRecord {
  id: string;
  action: JobAction;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  sourceApprovalId: string | null;
  payload: {
    corpus: CorpusName;
    dirOverride?: string;
  };
  summary: string | null;
  error: string | null;
}

interface JobStore {
  version: number;
  updatedAt: string;
  jobs: JobRecord[];
}

function emptyStore(): JobStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    jobs: [],
  };
}

async function loadJobStore(path: string): Promise<JobStore> {
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as JobStore;
    if (parsed.version !== CURRENT_VERSION || !Array.isArray(parsed.jobs)) {
      return emptyStore();
    }

    return parsed;
  } catch {
    return emptyStore();
  }
}

async function saveJobStore(path: string, store: JobStore): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(store, null, 2), "utf-8");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function enqueueJob(
  jobsPath: string,
  input: {
    action: JobAction;
    payload: JobRecord["payload"];
    sourceApprovalId?: string;
  }
): Promise<JobRecord> {
  const store = await loadJobStore(jobsPath);
  const now = new Date().toISOString();
  const job: JobRecord = {
    id: createId(),
    action: input.action,
    status: "queued",
    createdAt: now,
    updatedAt: now,
    sourceApprovalId: input.sourceApprovalId ?? null,
    payload: input.payload,
    summary: null,
    error: null,
  };

  await saveJobStore(jobsPath, {
    version: CURRENT_VERSION,
    updatedAt: now,
    jobs: [job, ...store.jobs],
  });

  return job;
}

export async function listJobs(jobsPath: string, status?: JobStatus): Promise<JobRecord[]> {
  const store = await loadJobStore(jobsPath);
  return status ? store.jobs.filter((job) => job.status === status) : store.jobs;
}

export async function runQueuedJobs(
  jobsPath: string,
  config: RecoryxConfig,
  limit?: number
): Promise<JobRecord[]> {
  const store = await loadJobStore(jobsPath);
  const queued = store.jobs.filter((job) => job.status === "queued");
  const selected = typeof limit === "number" && limit > 0 ? queued.slice(0, limit) : queued;
  const processed: JobRecord[] = [];

  for (const job of selected) {
    job.status = "running";
    job.updatedAt = new Date().toISOString();
    await saveJobStore(jobsPath, {
      version: CURRENT_VERSION,
      updatedAt: job.updatedAt,
      jobs: store.jobs,
    });

    try {
      switch (job.action) {
        case "index_corpus": {
          const result = await indexCorpus(config, job.payload.corpus, job.payload.dirOverride);
          job.status = "completed";
          job.updatedAt = new Date().toISOString();
          job.summary = `Indexed ${result.corpus}: ${result.documentCount} documents, ${result.chunkCount} chunks.`;
          job.error = null;
          break;
        }
        default:
          throw new Error(`Unsupported job action: ${job.action}`);
      }
    } catch (error) {
      job.status = "failed";
      job.updatedAt = new Date().toISOString();
      job.error = (error as Error).message;
    }

    await saveJobStore(jobsPath, {
      version: CURRENT_VERSION,
      updatedAt: job.updatedAt,
      jobs: store.jobs,
    });

    processed.push(job);
  }

  return processed;
}
