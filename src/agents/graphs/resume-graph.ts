import { ChatOpenAI } from "@langchain/openai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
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
  corpus: Annotation<string>,
  snapshot: Annotation<any | null>,
  git: Annotation<any | null>,
  support: Annotation<any | null>,
  brief: Annotation<any | null>,
});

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
  .addNode("load_snapshot", async (state) => ({
    snapshot: await resumeSnapshotService({ corpus: state.corpus }),
  }))
  .addNode("inspect_git", async () => ({
    git: await gitStatusService(),
  }))
  .addNode("retrieve_support", async (state) => ({
    support: state.snapshot?.found
      ? await searchContextService({
          query: state.snapshot.snapshot.query,
          corpus: state.corpus,
          topK: 3,
        })
      : null,
  }))
  .addNode("summarize_resume", summarizeResumeState)
  .addEdge(START, "load_snapshot")
  .addEdge("load_snapshot", "inspect_git")
  .addEdge("inspect_git", "retrieve_support")
  .addEdge("retrieve_support", "summarize_resume")
  .addEdge("summarize_resume", END)
  .compile();

export interface ResumeWorkflowResult {
  corpus: string;
  snapshot: Awaited<ReturnType<typeof resumeSnapshotService>>;
  git: Awaited<ReturnType<typeof gitStatusService>> | null;
  support: Awaited<ReturnType<typeof searchContextService>> | null;
  brief: z.infer<typeof ResumeBriefSchema>;
}

export async function runResumeGraph(corpus: string): Promise<ResumeWorkflowResult> {
  const result = await resumeGraph.invoke({
    corpus,
    snapshot: null,
    git: null,
    support: null,
    brief: null,
  });

  return {
    corpus: result.corpus,
    snapshot: result.snapshot,
    git: result.git,
    support: result.support,
    brief: result.brief,
  };
}
