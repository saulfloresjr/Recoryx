import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import { selectionLabel } from "../corpus/index.js";
import { findResumeContextSnapshot } from "../context/history.js";
import { collectGitContext } from "../git/index.js";
import type { CorpusSelection, RecoryxConfig } from "../types/index.js";

const AgentRouteSchema = z.object({
  intent: z.enum(["resume", "context", "search", "tools", "index"]),
  reason: z.string().min(1),
});

export interface AgentRoute {
  intent: z.infer<typeof AgentRouteSchema>["intent"];
  reason: string;
  source: "model" | "heuristic";
}

function isAmbiguousWorkflowQuery(query: string): boolean {
  return /\b(i|my|now|next|working|changed|continue|resume|should|stuck|focus|priority)\b/.test(
    query.trim().toLowerCase()
  );
}

function heuristicRoute(query: string): AgentRoute {
  const normalized = query.trim().toLowerCase();

  if (/\b(help|tools|commands|tooling)\b/.test(normalized)) {
    return {
      intent: "tools",
      reason: "The query asks about commands or tool capabilities.",
      source: "heuristic",
    };
  }

  if (/\b(reindex|index|refresh corpus|refresh index)\b/.test(normalized)) {
    return {
      intent: "index",
      reason: "The query asks to rebuild or refresh indexed state.",
      source: "heuristic",
    };
  }

  if (/\b(resume|pick up|continue where i left off|restore my context)\b/.test(normalized)) {
    return {
      intent: "resume",
      reason: "The query explicitly asks to restore or continue prior work.",
      source: "heuristic",
    };
  }

  if (
    /what was i working on|what matters right now|what changed|current work|recent work|next action/i.test(
      normalized
    )
  ) {
    return {
      intent: "context",
      reason: "The query looks like work recovery or prioritization.",
      source: "heuristic",
    };
  }

  return {
    intent: "search",
    reason: "The query looks like retrieval rather than workflow recovery.",
    source: "heuristic",
  };
}

export async function routeAgentQuery(
  query: string,
  corpus: CorpusSelection,
  config: RecoryxConfig
): Promise<AgentRoute> {
  const fallback = heuristicRoute(query);

  if (fallback.intent !== "search") {
    return fallback;
  }

  try {
    const [git, resumeSnapshot] = await Promise.all([
      collectGitContext(config.projectDir),
      findResumeContextSnapshot(config.contextHistoryPath, selectionLabel(corpus)),
    ]);

    const model = new ChatOpenAI({
      apiKey: config.apiKey,
      model: config.agentModel,
      temperature: 0,
    }).withStructuredOutput(AgentRouteSchema);

    const routed = await model.invoke([
      {
        role: "system",
        content:
          "You are a routing layer for a local workflow assistant. Choose exactly one intent: resume, context, search, tools, or index. Prefer resume/context for context-switch recovery and continuity questions. Prefer search for factual retrieval. Prefer tools for command-discovery questions. Prefer index only when the user explicitly asks to refresh or rebuild indexed state.",
      },
      {
        role: "user",
        content: JSON.stringify({
          query,
          corpus,
          currentBranch: git.branchName,
          changedFiles: git.changedFiles.slice(0, 8),
          recentCommits: git.recentCommits.slice(0, 5),
          hasResumeSnapshot: Boolean(resumeSnapshot),
          latestResumeQuery: resumeSnapshot?.query ?? null,
        }),
      },
    ]);

    const modelRoute: AgentRoute = {
      intent: routed.intent,
      reason: routed.reason,
      source: "model",
    };

    if (modelRoute.intent === "search") {
      return modelRoute;
    }

    if (isAmbiguousWorkflowQuery(query)) {
      return modelRoute;
    }

    return fallback;
  } catch {
    return fallback;
  }
}
