import chalk from "chalk";
import { getWorkflowRun, listWorkflowRuns } from "../../agents/state/store.js";
import { loadConfig } from "../../utils/config.js";

export async function workflowsCommand(id?: string): Promise<void> {
  const config = loadConfig();

  if (id) {
    const run = await getWorkflowRun(config.workflowStatePath, id);
    console.log();
    console.log(chalk.bold.cyan("🧾 Workflow Run"));
    console.log(chalk.dim("─".repeat(60)));

    if (!run) {
      console.log(chalk.yellow(`  Workflow run ${id} was not found.`));
      console.log();
      return;
    }

    console.log(chalk.bold.white(run.id));
    console.log(chalk.dim(`  ${run.workflowType}  ${run.status}  started=${run.startedAt}`));
    console.log(chalk.dim(`  current node: ${run.currentNode ?? "-"}`));
    console.log(chalk.dim(`  corpus: ${run.input.corpus}`));
    if (run.outputSummary) {
      console.log(`  ${run.outputSummary.answer}`);
      console.log();
      if (run.outputSummary.nextActions.length > 0) {
        console.log(chalk.bold.cyan("Next Actions"));
        for (const action of run.outputSummary.nextActions) {
          console.log(`  - ${action}`);
        }
      }
    }
    if (run.error) {
      console.log(chalk.red(`  error: ${run.error}`));
    }
    console.log();
    return;
  }

  const runs = await listWorkflowRuns(config.workflowStatePath);
  console.log();
  console.log(chalk.bold.cyan("🧾 Workflow Runs"));
  console.log(chalk.dim("─".repeat(60)));

  if (runs.length === 0) {
    console.log(chalk.yellow("  No workflow runs found."));
    console.log();
    return;
  }

  for (const run of runs) {
    console.log(chalk.bold.white(run.id));
    console.log(
      chalk.dim(`  ${run.workflowType}  ${run.status}  corpus=${run.input.corpus}  updated=${run.updatedAt}`)
    );
    if (run.outputSummary) {
      console.log(`  ${run.outputSummary.answer}`);
    }
    if (run.error) {
      console.log(chalk.red(`  error: ${run.error}`));
    }
    console.log();
  }
}
