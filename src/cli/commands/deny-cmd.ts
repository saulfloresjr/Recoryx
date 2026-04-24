import chalk from "chalk";
import { denyApprovalRequest } from "../../agents/approvals/store.js";
import { loadConfig } from "../../utils/config.js";

export async function denyCommand(id: string, note?: string): Promise<void> {
  const config = loadConfig();
  const approval = await denyApprovalRequest(config.approvalsPath, id, note);

  console.log();
  console.log(chalk.bold.cyan("🚫 Approval Denied"));
  console.log(chalk.dim("─".repeat(60)));
  console.log(`  id: ${approval.id}`);
  console.log(`  action: ${approval.action}`);
  console.log(`  status: ${approval.status}`);
  console.log();
}
