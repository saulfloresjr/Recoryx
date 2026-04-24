import chalk from "chalk";
import { createApprovalRequest } from "../../agents/approvals/store.js";
import { routeAgentQuery } from "../../agents/router.js";
import {
  appendTraceEvent,
  createTraceSubjectId,
} from "../../agents/tracing/store.js";
import { parseCorpusName, parseCorpusSelection } from "../../corpus/index.js";
import { loadConfig } from "../../utils/config.js";
import { contextCommand } from "./context-cmd.js";
import { resumeCommand } from "./resume-cmd.js";
import { searchCommand } from "./search-cmd.js";
import { toolsCommand } from "./tools-cmd.js";

interface AgentCommandOptions {
  corpus?: string;
  topK?: number;
  sinceLast?: boolean;
  saveSnapshot?: boolean;
  allowWrite?: boolean;
}

export async function agentCommand(
  query: string,
  options: AgentCommandOptions = {}
): Promise<void> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(options.corpus, "project");
  const traceId = createTraceSubjectId("agent");
  const route = await routeAgentQuery(query, corpus, config);

  await appendTraceEvent(config.tracesPath, {
    subjectId: traceId,
    subjectType: "agent",
    type: "agent.route.selected",
    payload: {
      query,
      corpus,
      intent: route.intent,
      source: route.source,
      reason: route.reason,
    },
  });

  console.log();
  console.log(chalk.bold.cyan("🧠 Agent Router"));
  console.log(chalk.dim("─".repeat(60)));
  console.log(chalk.dim(`  trace: ${traceId}`));
  console.log(chalk.dim(`  intent: ${route.intent}  source: ${route.source}`));
  console.log(chalk.dim(`  reason: ${route.reason}`));
  console.log();

  switch (route.intent) {
    case "resume":
      await appendTraceEvent(config.tracesPath, {
        subjectId: traceId,
        subjectType: "agent",
        type: "agent.route.executed",
        payload: { intent: route.intent },
      });
      await resumeCommand({ corpus: options.corpus });
      return;
    case "context":
      await appendTraceEvent(config.tracesPath, {
        subjectId: traceId,
        subjectType: "agent",
        type: "agent.route.executed",
        payload: { intent: route.intent },
      });
      await contextCommand(query, {
        corpus: options.corpus,
        sinceLast: options.sinceLast,
        saveSnapshot: options.saveSnapshot,
      });
      return;
    case "tools":
      await appendTraceEvent(config.tracesPath, {
        subjectId: traceId,
        subjectType: "agent",
        type: "agent.route.executed",
        payload: { intent: route.intent },
      });
      await toolsCommand();
      return;
    case "index":
      const approval = await createApprovalRequest(config.approvalsPath, {
        action: "index_corpus",
        query,
        reason: route.reason,
        payload: {
          corpus: parseCorpusName(options.corpus, "project"),
        },
      });

      console.log(chalk.bold.cyan("Approval Request Created"));
      console.log(`  id: ${approval.id}`);
      console.log(`  action: ${approval.action}`);
      console.log(`  corpus: ${approval.payload.corpus}`);
      console.log(`  reason: ${approval.reason}`);
      console.log();
      console.log(chalk.dim(`  Approve: recoryx approve ${approval.id}`));
      console.log(chalk.dim(`  Deny:    recoryx deny ${approval.id}`));
      await appendTraceEvent(config.tracesPath, {
        subjectId: traceId,
        subjectType: "agent",
        type: "agent.route.executed",
        payload: { intent: route.intent, approvalId: approval.id },
      });
      console.log();
      return;
    case "search":
    default:
      await appendTraceEvent(config.tracesPath, {
        subjectId: traceId,
        subjectType: "agent",
        type: "agent.route.executed",
        payload: { intent: route.intent },
      });
      await searchCommand(query, options.topK, options.corpus);
  }
}
