import chalk from "chalk";
import { type JobStatus, listJobs } from "../../agents/jobs/store.js";
import { loadConfig } from "../../utils/config.js";

export async function jobsCommand(status?: JobStatus): Promise<void> {
  const config = loadConfig();
  const jobs = await listJobs(config.jobsPath, status);

  console.log();
  console.log(chalk.bold.cyan("🗂 Background Jobs"));
  console.log(chalk.dim("─".repeat(60)));

  if (jobs.length === 0) {
    console.log(chalk.yellow("  No matching jobs found."));
    console.log();
    return;
  }

  for (const job of jobs) {
    console.log(chalk.bold.white(job.id));
    console.log(
      chalk.dim(
        `  ${job.status}  ${job.action}  corpus=${job.payload.corpus}  created=${job.createdAt}`
      )
    );
    if (job.sourceApprovalId) {
      console.log(chalk.dim(`  approval: ${job.sourceApprovalId}`));
    }
    if (job.summary) {
      console.log(chalk.dim(`  summary: ${job.summary}`));
    }
    if (job.error) {
      console.log(chalk.red(`  error: ${job.error}`));
    }
    console.log();
  }
}
