import chalk from "chalk";
import {
  type ApprovalStatus,
  listApprovalRequests,
} from "../../agents/approvals/store.js";
import { loadConfig } from "../../utils/config.js";

export async function approvalsCommand(status?: ApprovalStatus): Promise<void> {
  const config = loadConfig();
  const approvals = await listApprovalRequests(config.approvalsPath, status);

  console.log();
  console.log(chalk.bold.cyan("✅ Approval Requests"));
  console.log(chalk.dim("─".repeat(60)));

  if (approvals.length === 0) {
    console.log(chalk.yellow("  No matching approval requests found."));
    console.log();
    return;
  }

  for (const approval of approvals) {
    console.log(chalk.bold.white(approval.id));
    console.log(
      chalk.dim(
        `  ${approval.status}  ${approval.action}  corpus=${approval.payload.corpus}  created=${approval.createdAt}`
      )
    );
    console.log(`  ${approval.query}`);
    console.log(chalk.dim(`  reason: ${approval.reason}`));
    if (approval.executionSummary) {
      console.log(chalk.dim(`  executed: ${approval.executionSummary}`));
    }
    if (approval.error) {
      console.log(chalk.red(`  error: ${approval.error}`));
    }
    console.log();
  }
}
