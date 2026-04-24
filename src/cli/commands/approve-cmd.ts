import chalk from "chalk";
import {
  approveAndExecuteRequest,
  approveAndQueueRequest,
} from "../../agents/approvals/store.js";
import { loadConfig } from "../../utils/config.js";

export async function approveCommand(
  id: string,
  note?: string,
  background?: boolean
): Promise<void> {
  const config = loadConfig();

  if (background) {
    const { approval, jobId } = await approveAndQueueRequest(
      config.approvalsPath,
      config.jobsPath,
      id,
      note
    );

    console.log();
    console.log(chalk.bold.cyan("✅ Approval Queued"));
    console.log(chalk.dim("─".repeat(60)));
    console.log(`  id: ${approval.id}`);
    console.log(`  status: ${approval.status}`);
    console.log(`  action: ${approval.action}`);
    console.log(`  job: ${jobId}`);
    console.log(chalk.dim(`  Run later with: recoryx run-jobs`));
    console.log();
    return;
  }

  const approval = await approveAndExecuteRequest(config.approvalsPath, id, config, note);

  console.log();
  console.log(chalk.bold.cyan("✅ Approval Processed"));
  console.log(chalk.dim("─".repeat(60)));
  console.log(`  id: ${approval.id}`);
  console.log(`  status: ${approval.status}`);
  console.log(`  action: ${approval.action}`);
  if (approval.executionSummary) {
    console.log(`  result: ${approval.executionSummary}`);
  }
  if (approval.error) {
    console.log(chalk.red(`  error: ${approval.error}`));
  }
  console.log();
}
