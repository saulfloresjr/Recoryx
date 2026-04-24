import { ChatOpenAI } from "@langchain/openai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
import {
  createWorkflowRun,
  getWorkflowRun,
  updateWorkflowRun,
} from "../state/store.js";
import { appendTraceEvent } from "../tracing/store.js";
import { loadConfig } from "../../utils/config.js";
import {
  gitStatusService,
  resumeSnapshotService,
  searchContextService,
} from "../tools/services.js";

const ResumeBriefSchema = z.object({
  answer: z.string(),
  nextActions: z.array(z.string()).default([]),
  focusFiles: z.array(z.string()).default([]),
  driftSummary: z.string(),
});

const ResumeGraphState = Annotation.Root({
  runId: Annotation<string>,
  corpus: Annotation<string>,
  snapshot: Annotation<any | null>,
  git: Annotation<any | null>,
  support: Annotation<any | null>,
  brief: Annotation<any | null>,
});

async function markWorkflowNode(runId: string, nodeName: string): Promise<void> {
  const config = loadConfig();
  await updateWorkflowRun(config.workflowStatePath, runId, { currentNode: nodeName });
  await appendTraceEvent(config.tracesPath, {
    subjectId: runId,
    subjectType: "workflow",
    type: "workflow.node.enter",
    payload: {
      node: nodeName,
    },
  });
}

function fallbackResumeBrief(state: typeof ResumeGraphState.State) {
  const snapshot = state.snapshot?.snapshot;
  const git = state.git;
  const supportResults = state.support?.results ?? [];

  return {
    answer: snapshot?.answer ?? "No saved resumable context was found.",
    nextActions: snapshot?.nextActions ?? [],
    focusFiles: supportResults.slice(0, 3).map((result: any) => result.source),
    driftSummary:
      git && git.changedFiles.length > 0
        ? `Current git drift includes ${git.changedFiles.slice(0, 3).join(", ")}.`
        : "No major git drift is visible from the current working tree.",
  };
}

async function summarizeResumeState(state: typeof ResumeGraphState.State) {
  await markWorkflowNode(state.runId, "summarize_resume");
  const snapshot = state.snapshot?.snapshot;
  if (!snapshot) {
    return {
      brief: {
        answer: "No saved resumable context was found.",
        nextActions: [],
        focusFiles: [],
        driftSummary: "Run `recoryx context` first to save a resumable snapshot.",
      },
    };
  }

  const config = loadConfig();

  try {
    const model = new ChatOpenAI({
      apiKey: config.apiKey,
      model: config.assistantModel,
      temperature: 0.2,
    }).withStructuredOutput(ResumeBriefSchema);

    const brief = await model.invoke([
      {
        role: "system",
        content:
          "You are reconstructing context after a context switch. Use only the supplied snapshot, git drift, and retrieval evidence. Keep the answer concise and action-oriented.",
      },
      {
        role: "user",
        content: JSON.stringify({
          corpus: state.corpus,
          snapshot,
          git: state.git,
          support: state.support,
        }),
      },
    ]);

    return { brief };
  } catch {
    return { brief: fallbackResumeBrief(state) };
  }
}

const resumeGraph = new StateGraph(ResumeGraphState)
  .addNode("load_snapshot", async (state) => {
    await markWorkflowNode(state.runId, "load_snapshot");
    return {
    snapshot: await resumeSnapshotService({ corpus: state.corpus }),
    };
  })
  .addNode("inspect_git", async (state) => {
    await markWorkflowNode(state.runId, "inspect_git");
    return {
    git: await gitStatusService(),
    };
  })
  .addNode("retrieve_support", async (state) => {
    await markWorkflowNode(state.runId, "retrieve_support");
    return {
    support: state.snapshot?.found
      ? await searchContextService({
          query: state.snapshot.snapshot.query,
          corpus: state.corpus,
          topK: 3,
        })
      : null,
    };
  })
  .addNode("summarize_resume", summarizeResumeState)
  .addEdge(START, "load_snapshot")
  .addEdge("load_snapshot", "inspect_git")
  .addEdge("inspect_git", "retrieve_support")
  .addEdge("retrieve_support", "summarize_resume")
  .addEdge("summarize_resume", END)
  .compile();

export interface ResumeWorkflowResult {
  runId: string;
  corpus: string;
  snapshot: Awaited<ReturnType<typeof resumeSnapshotService>>;
  git: Awaited<ReturnType<typeof gitStatusService>> | null;
  support: Awaited<ReturnType<typeof searchContextService>> | null;
  brief: z.infer<typeof ResumeBriefSchema>;
}

export async function runResumeGraph(
  corpus: string,
  continueFromRunId?: string
): Promise<ResumeWorkflowResult> {
  const config = loadConfig();
  const existingRun = continueFromRunId
    ? await getWorkflowRun(config.workflowStatePath, continueFromRunId)
    : null;
  const run = existingRun
    ? await updateWorkflowRun(config.workflowStatePath, existingRun.id, {
        status: "running",
        completedAt: null,
        currentNode: null,
        error: null,
      })
    : await createWorkflowRun(config.workflowStatePath, {
        workflowType: "resume",
        corpus,
      });

  await appendTraceEvent(config.tracesPath, {
    subjectId: run.id,
    subjectType: "workflow",
    type: continueFromRunId ? "workflow.restarted" : "workflow.started",
    payload: {
      workflowType: "resume",
      corpus,
      continueFromRunId: continueFromRunId ?? null,
    },
  });

  try {
    const result = await resumeGraph.invoke({
      runId: run.id,
      corpus,
      snapshot: null,
      git: null,
      support: null,
      brief: null,
    });

    await updateWorkflowRun(config.workflowStatePath, run.id, {
      status: "completed",
      completedAt: new Date().toISOString(),
      currentNode: null,
      outputSummary: {
        answer: result.brief.answer,
        nextActions: result.brief.nextActions,
        focusFiles: result.brief.focusFiles,
      },
      error: null,
    });

    await appendTraceEvent(config.tracesPath, {
      subjectId: run.id,
      subjectType: "workflow",
      type: "workflow.completed",
      payload: {
        workflowType: "resume",
        corpus: result.corpus,
        answer: result.brief.answer,
        nextActions: result.brief.nextActions,
        focusFiles: result.brief.focusFiles,
      },
    });

    return {
      runId: run.id,
      corpus: result.corpus,
      snapshot: result.snapshot,
      git: result.git,
      support: result.support,
      brief: result.brief,
    };
  } catch (error) {
    await updateWorkflowRun(config.workflowStatePath, run.id, {
      status: "failed",
      completedAt: new Date().toISOString(),
      error: (error as Error).message,
    });
    await appendTraceEvent(config.tracesPath, {
      subjectId: run.id,
      subjectType: "workflow",
      type: "workflow.failed",
      payload: {
        workflowType: "resume",
        corpus,
        error: (error as Error).message,
      },
    });
    throw error;
  }
}
