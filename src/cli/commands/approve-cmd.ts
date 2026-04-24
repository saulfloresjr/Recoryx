import chalk from "chalk";
import { approveAndExecuteRequest } from "../../agents/approvals/store.js";
import { loadConfig } from "../../utils/config.js";

export async function approveCommand(id: string, note?: string): Promise<void> {
  const config = loadConfig();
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
