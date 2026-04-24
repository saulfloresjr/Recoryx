import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  chunksService,
  gitStatusService,
  indexCorpusService,
  resumeSnapshotService,
  searchContextService,
  snapshotDiffService,
} from "./services.js";

function jsonToolResult(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export const searchContextTool = tool(
  async (input) => jsonToolResult(await searchContextService(input)),
  {
    name: "search_context",
    description:
      "Search the Recoryx corpus and return grounded retrieval results with metadata.",
    schema: z.object({
      query: z.string().min(1),
      corpus: z.enum(["core", "project", "all"]).optional(),
      topK: z.number().int().positive().max(20).optional(),
    }),
  }
);

export const gitStatusTool = tool(async () => jsonToolResult(await gitStatusService()), {
  name: "git_status",
  description:
    "Return current branch, changed files, and recent commits for the active project repo.",
  schema: z.object({}),
});

export const resumeSnapshotTool = tool(
  async (input) => jsonToolResult(await resumeSnapshotService(input)),
  {
    name: "resume_snapshot",
    description:
      "Load the latest resumable workstream snapshot for a corpus so a workflow can recover prior context.",
    schema: z.object({
      corpus: z.enum(["core", "project", "all"]).optional(),
    }),
  }
);

export const chunksTool = tool(async (input) => jsonToolResult(await chunksService(input)), {
  name: "inspect_chunks",
  description:
    "Inspect indexed chunks from a corpus, optionally filtered by source path.",
  schema: z.object({
    corpus: z.enum(["core", "project", "all"]).optional(),
    source: z.string().optional(),
    limit: z.number().int().positive().max(50).optional(),
    textLength: z.number().int().positive().max(1000).optional(),
  }),
});

export const indexCorpusTool = tool(
  async (input) => jsonToolResult(await indexCorpusService(input)),
  {
    name: "index_corpus",
    description:
      "Index either the core or project corpus and save the resulting vector store, ANN index, and graph index.",
    schema: z.object({
      corpus: z.enum(["core", "project"]).optional(),
      dir: z.string().optional(),
    }),
  }
);

export const snapshotDiffTool = tool(
  async (input) => jsonToolResult(await snapshotDiffService(input)),
  {
    name: "snapshot_diff",
    description:
      "Compare a query-specific snapshot against the latest resumable snapshot in the same corpus scope.",
    schema: z.object({
      query: z.string().min(1),
      corpus: z.enum(["core", "project", "all"]).optional(),
    }),
  }
);

export const recoryxTools = [
  searchContextTool,
  gitStatusTool,
  resumeSnapshotTool,
  chunksTool,
  indexCorpusTool,
  snapshotDiffTool,
] as const;

export function getRecoryxTools() {
  return [...recoryxTools];
}
