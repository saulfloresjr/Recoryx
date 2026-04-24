/**
 * Configuration loader.
 *
 * Reads from .env file and environment variables.
 * All config is validated eagerly so failures happen at startup, not mid-run.
 */

import dotenv from "dotenv";
import type { RecoryxConfig } from "../types/index.js";

dotenv.config();

function parseNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;

  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid ${name}: expected a number, got \"${raw}\".`);
  }

  return value;
}

function parseInteger(name: string, fallback: number): number {
  const value = parseNumber(name, fallback);
  if (!Number.isInteger(value)) {
    throw new Error(`Invalid ${name}: expected an integer, got \"${value}\".`);
  }

  return value;
}

function parseBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (!raw) return fallback;

  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;

  throw new Error(`Invalid ${name}: expected a boolean, got \"${raw}\".`);
}

export function loadConfig(): RecoryxConfig {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Missing OPENAI_API_KEY. Copy .env.example to .env and add your key."
    );
  }

  const alpha = parseNumber("RANK_ALPHA", 0.7);
  const beta = parseNumber("RANK_BETA", 0.2);
  const gamma = parseNumber("RANK_GAMMA", 0.1);
  const delta = parseNumber("GRAPH_DELTA", 0.15);
  const recencyHalfLifeDays = parseNumber("RECENCY_HALF_LIFE_DAYS", 30);
  const hybridLambda = parseNumber("HYBRID_LAMBDA", 0.7);
  const annCentroidCount = parseInteger("ANN_CENTROID_COUNT", 0);
  const annProbeCount = parseInteger("ANN_PROBE_COUNT", 1);
  const graphSimilarityNeighbors = parseInteger("GRAPH_SIMILARITY_NEIGHBORS", 2);
  const graphSeedCount = parseInteger("GRAPH_SEED_COUNT", 3);
  const graphNeighborCount = parseInteger("GRAPH_NEIGHBOR_COUNT", 3);
  const graphSimilarityThreshold = parseNumber("GRAPH_SIMILARITY_THRESHOLD", 0.75);
  const contextTopK = parseInteger("CONTEXT_TOP_K", 8);
  const contextHistoryLimit = parseInteger("CONTEXT_HISTORY_LIMIT", 50);
  const rerankCandidates = parseInteger("RERANK_CANDIDATES", 20);
  const coreDir = process.env.CORE_DIR || process.env.NOTES_DIR || "./data/notes";
  const projectDir = process.env.PROJECT_DIR || process.env.WORKSPACE_DIR || ".";
  const coreStorePath =
    process.env.CORE_STORE_PATH || "./.recoryx/core-store.json";
  const projectStorePath =
    process.env.PROJECT_STORE_PATH || "./.recoryx/project-store.json";
  const coreAnnPath =
    process.env.CORE_ANN_PATH || "./.recoryx/core-ann-index.json";
  const projectAnnPath =
    process.env.PROJECT_ANN_PATH || "./.recoryx/project-ann-index.json";
  const coreGraphPath =
    process.env.CORE_GRAPH_PATH || "./.recoryx/core-graph.json";
  const projectGraphPath =
    process.env.PROJECT_GRAPH_PATH || "./.recoryx/project-graph.json";
  const approvalsPath =
    process.env.APPROVALS_PATH || "./.recoryx/approvals.json";
  const jobsPath =
    process.env.JOBS_PATH || "./.recoryx/jobs.json";
  const workflowStatePath =
    process.env.WORKFLOW_STATE_PATH || "./.recoryx/workflows.json";
  const tracesPath =
    process.env.TRACES_PATH || "./.recoryx/traces.json";

  if (alpha < 0 || beta < 0 || gamma < 0 || delta < 0) {
    throw new Error("RANK_ALPHA, RANK_BETA, RANK_GAMMA, and GRAPH_DELTA must be non-negative.");
  }

  if (alpha + beta + gamma + delta === 0) {
    throw new Error("At least one ranking weight must be greater than zero.");
  }

  if (recencyHalfLifeDays <= 0) {
    throw new Error("RECENCY_HALF_LIFE_DAYS must be greater than zero.");
  }

  if (hybridLambda < 0 || hybridLambda > 1) {
    throw new Error("HYBRID_LAMBDA must be between 0 and 1.");
  }

  if (annCentroidCount < 0) {
    throw new Error("ANN_CENTROID_COUNT must be zero or greater.");
  }

  if (annProbeCount <= 0) {
    throw new Error("ANN_PROBE_COUNT must be greater than zero.");
  }

  if (graphSimilarityNeighbors <= 0) {
    throw new Error("GRAPH_SIMILARITY_NEIGHBORS must be greater than zero.");
  }

  if (graphSeedCount <= 0) {
    throw new Error("GRAPH_SEED_COUNT must be greater than zero.");
  }

  if (graphNeighborCount <= 0) {
    throw new Error("GRAPH_NEIGHBOR_COUNT must be greater than zero.");
  }

  if (graphSimilarityThreshold < 0 || graphSimilarityThreshold > 1) {
    throw new Error("GRAPH_SIMILARITY_THRESHOLD must be between 0 and 1.");
  }

  if (rerankCandidates <= 0) {
    throw new Error("RERANK_CANDIDATES must be greater than zero.");
  }

  if (contextTopK <= 0) {
    throw new Error("CONTEXT_TOP_K must be greater than zero.");
  }

  if (contextHistoryLimit <= 0) {
    throw new Error("CONTEXT_HISTORY_LIMIT must be greater than zero.");
  }

  return {
    apiKey,
    embeddingModel: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
    notesDir: coreDir,
    coreDir,
    includeWorkspace: false,
    workspaceDir: projectDir,
    projectDir,
    storePath: projectStorePath,
    coreStorePath,
    projectStorePath,
    topK: parseInt(process.env.TOP_K || "5", 10),
    alpha,
    beta,
    gamma,
    delta,
    recencyHalfLifeDays,
    hybridLambda,
    annPath: projectAnnPath,
    coreAnnPath,
    projectAnnPath,
    annCentroidCount,
    annProbeCount,
    graphPath: projectGraphPath,
    coreGraphPath,
    projectGraphPath,
    graphSimilarityNeighbors,
    graphSimilarityThreshold,
    graphSeedCount,
    graphNeighborCount,
    assistantModel: process.env.ASSISTANT_MODEL || "gpt-4o-mini",
    agentModel: process.env.AGENT_MODEL || process.env.ASSISTANT_MODEL || "gpt-4o-mini",
    contextTopK,
    contextHistoryPath:
      process.env.CONTEXT_HISTORY_PATH || "./.recoryx/context-history.json",
    approvalsPath,
    jobsPath,
    workflowStatePath,
    tracesPath,
    contextHistoryLimit,
    rerankModel: process.env.RERANK_MODEL || "gpt-4o-mini",
    rerankCandidates,
  };
}
