import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { enqueueJob } from "../jobs/store.js";
import { indexCorpus } from "../../indexing/index.js";
import type { CorpusName, RecoryxConfig } from "../../types/index.js";

const CURRENT_VERSION = 1;

export type ApprovalAction = "index_corpus";
export type ApprovalStatus = "pending" | "approved" | "denied" | "executed" | "failed";

export interface ApprovalRequest {
  id: string;
  action: ApprovalAction;
  status: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
  query: string;
  reason: string;
  payload: {
    corpus: CorpusName;
    dirOverride?: string;
  };
  decisionNote: string | null;
  executionSummary: string | null;
  error: string | null;
}

interface ApprovalStore {
  version: number;
  updatedAt: string;
  approvals: ApprovalRequest[];
}

function emptyStore(): ApprovalStore {
  return {
    version: CURRENT_VERSION,
    updatedAt: new Date().toISOString(),
    approvals: [],
  };
}

async function loadApprovalStore(path: string): Promise<ApprovalStore> {
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as ApprovalStore;
    if (parsed.version !== CURRENT_VERSION || !Array.isArray(parsed.approvals)) {
      return emptyStore();
    }

    return parsed;
  } catch {
    return emptyStore();
  }
}

async function saveApprovalStore(path: string, store: ApprovalStore): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(store, null, 2), "utf-8");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createApprovalRequest(
  approvalsPath: string,
  input: {
    action: ApprovalAction;
    query: string;
    reason: string;
    payload: ApprovalRequest["payload"];
  }
): Promise<ApprovalRequest> {
  const store = await loadApprovalStore(approvalsPath);
  const now = new Date().toISOString();
  const request: ApprovalRequest = {
    id: createId(),
    action: input.action,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    query: input.query,
    reason: input.reason,
    payload: input.payload,
    decisionNote: null,
    executionSummary: null,
    error: null,
  };

  await saveApprovalStore(approvalsPath, {
    version: CURRENT_VERSION,
    updatedAt: now,
    approvals: [request, ...store.approvals],
  });

  return request;
}

export async function listApprovalRequests(
  approvalsPath: string,
  status?: ApprovalStatus
): Promise<ApprovalRequest[]> {
  const store = await loadApprovalStore(approvalsPath);
  return status ? store.approvals.filter((approval) => approval.status === status) : store.approvals;
}

export async function denyApprovalRequest(
  approvalsPath: string,
  id: string,
  note?: string
): Promise<ApprovalRequest> {
  const store = await loadApprovalStore(approvalsPath);
  const approval = store.approvals.find((entry) => entry.id === id);
  if (!approval) {
    throw new Error(`Approval request ${id} was not found.`);
  }

  if (approval.status !== "pending") {
    throw new Error(`Approval request ${id} is ${approval.status} and cannot be denied.`);
  }

  approval.status = "denied";
  approval.updatedAt = new Date().toISOString();
  approval.decisionNote = note ?? null;

  await saveApprovalStore(approvalsPath, {
    version: CURRENT_VERSION,
    updatedAt: approval.updatedAt,
    approvals: store.approvals,
  });

  return approval;
}

export async function approveAndExecuteRequest(
  approvalsPath: string,
  id: string,
  config: RecoryxConfig,
  note?: string
): Promise<ApprovalRequest> {
  const store = await loadApprovalStore(approvalsPath);
  const approval = store.approvals.find((entry) => entry.id === id);
  if (!approval) {
    throw new Error(`Approval request ${id} was not found.`);
  }

  if (approval.status !== "pending") {
    throw new Error(`Approval request ${id} is ${approval.status} and cannot be approved.`);
  }

  approval.status = "approved";
  approval.updatedAt = new Date().toISOString();
  approval.decisionNote = note ?? null;

  await saveApprovalStore(approvalsPath, {
    version: CURRENT_VERSION,
    updatedAt: approval.updatedAt,
    approvals: store.approvals,
  });

  try {
    switch (approval.action) {
      case "index_corpus": {
        const result = await indexCorpus(config, approval.payload.corpus, approval.payload.dirOverride);
        approval.status = "executed";
        approval.updatedAt = new Date().toISOString();
        approval.executionSummary = `Indexed ${result.corpus}: ${result.documentCount} documents, ${result.chunkCount} chunks.`;
        approval.error = null;
        break;
      }
      default:
        throw new Error(`Unsupported approval action: ${approval.action}`);
    }
  } catch (error) {
    approval.status = "failed";
    approval.updatedAt = new Date().toISOString();
    approval.error = (error as Error).message;
  }

  await saveApprovalStore(approvalsPath, {
    version: CURRENT_VERSION,
    updatedAt: approval.updatedAt,
    approvals: store.approvals,
  });

  return approval;
}

export async function approveAndQueueRequest(
  approvalsPath: string,
  jobsPath: string,
  id: string,
  note?: string
): Promise<{ approval: ApprovalRequest; jobId: string }> {
  const store = await loadApprovalStore(approvalsPath);
  const approval = store.approvals.find((entry) => entry.id === id);
  if (!approval) {
    throw new Error(`Approval request ${id} was not found.`);
  }

  if (approval.status !== "pending") {
    throw new Error(`Approval request ${id} is ${approval.status} and cannot be queued.`);
  }

  const job = await enqueueJob(jobsPath, {
    action: approval.action,
    payload: approval.payload,
    sourceApprovalId: approval.id,
  });

  approval.status = "approved";
  approval.updatedAt = new Date().toISOString();
  approval.decisionNote = note ?? null;
  approval.executionSummary = `Queued as job ${job.id}.`;
  approval.error = null;

  await saveApprovalStore(approvalsPath, {
    version: CURRENT_VERSION,
    updatedAt: approval.updatedAt,
    approvals: store.approvals,
  });

  return { approval, jobId: job.id };
}
