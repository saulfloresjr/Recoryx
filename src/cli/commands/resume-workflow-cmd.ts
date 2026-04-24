import chalk from "chalk";
import { runResumeGraph } from "../../agents/graphs/resume-graph.js";
import { parseCorpusSelection, selectionLabel } from "../../corpus/index.js";

interface ResumeWorkflowOptions {
  corpus?: string;
  continueId?: string;
}

function printList(label: string, items: string[]): void {
  if (items.length === 0) return;

  console.log(chalk.bold.cyan(label));
  for (const item of items) {
    console.log(`  - ${item}`);
  }
  console.log();
}

export async function resumeWorkflowCommand(
  options: ResumeWorkflowOptions = {}
): Promise<void> {
  const corpus = parseCorpusSelection(options.corpus, "project");
  const result = await runResumeGraph(selectionLabel(corpus), options.continueId);

  console.log();
  console.log(chalk.bold.cyan("🔁 Resume Workflow") + chalk.dim(` [${result.corpus}]`));
  console.log(chalk.dim("─".repeat(60)));
  console.log(chalk.dim(`  run id: ${result.runId}`));

  if (!result.snapshot.found || !result.snapshot.snapshot) {
    console.log(chalk.yellow("  No resumable snapshot found for this corpus."));
    console.log();
    return;
  }

  console.log(chalk.dim(`  saved query: ${result.snapshot.snapshot.query}`));
  console.log(chalk.dim(`  saved at: ${result.snapshot.snapshot.createdAt}`));
  console.log();
  console.log(`  ${result.brief.answer}`);
  console.log();

  console.log(chalk.bold.cyan("Drift Summary"));
  console.log(`  ${result.brief.driftSummary}`);
  console.log();

  printList("Next Actions", result.brief.nextActions);
  printList("Focus Files", result.brief.focusFiles);

  if (result.git) {
    printList("Current Changed Files", result.git.changedFiles.slice(0, 8));
    printList("Current Recent Commits", result.git.recentCommits.slice(0, 5));
  }
}
