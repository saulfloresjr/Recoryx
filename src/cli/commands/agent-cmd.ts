import chalk from "chalk";
import { routeAgentQuery } from "../../agents/router.js";
import { parseCorpusSelection } from "../../corpus/index.js";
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
  const route = await routeAgentQuery(query, corpus, config);

  console.log();
  console.log(chalk.bold.cyan("🧠 Agent Router"));
  console.log(chalk.dim("─".repeat(60)));
  console.log(chalk.dim(`  intent: ${route.intent}  source: ${route.source}`));
  console.log(chalk.dim(`  reason: ${route.reason}`));
  console.log();

  switch (route.intent) {
    case "resume":
      await resumeCommand({ corpus: options.corpus });
      return;
    case "context":
      await contextCommand(query, {
        corpus: options.corpus,
        sinceLast: options.sinceLast,
        saveSnapshot: options.saveSnapshot,
      });
      return;
    case "tools":
      await toolsCommand();
      return;
    case "index":
      console.log(
        chalk.yellow(
          options.allowWrite
            ? "  Index routing is detected, but LG2 does not auto-execute write flows yet. Use `recoryx index core` or `recoryx index project` directly."
            : "  This request maps to indexing or refresh. Use `recoryx index core` or `recoryx index project` directly."
        )
      );
      console.log();
      return;
    case "search":
    default:
      await searchCommand(query, options.topK, options.corpus);
  }
}
