import chalk from "chalk";
import { runQueuedJobs } from "../../agents/jobs/store.js";
import { loadConfig } from "../../utils/config.js";

export async function runJobsCommand(limit?: number): Promise<void> {
  const config = loadConfig();
  const processed = await runQueuedJobs(config.jobsPath, config, limit);

  console.log();
  console.log(chalk.bold.cyan("▶ Background Job Runner"));
  console.log(chalk.dim("─".repeat(60)));

  if (processed.length === 0) {
    console.log(chalk.yellow("  No queued jobs were available to run."));
    console.log();
    return;
  }

  for (const job of processed) {
    console.log(chalk.bold.white(job.id));
    console.log(chalk.dim(`  ${job.status}  ${job.action}  corpus=${job.payload.corpus}`));
    if (job.summary) {
      console.log(chalk.dim(`  ${job.summary}`));
    }
    if (job.error) {
      console.log(chalk.red(`  ${job.error}`));
    }
    console.log();
  }
}
