import chalk from "chalk";
import { getRecoryxTools } from "../../agents/tools/index.js";

export async function toolsCommand(): Promise<void> {
  const tools = getRecoryxTools();

  console.log();
  console.log(chalk.bold.cyan("🧰 Agent Tools"));
  console.log(chalk.dim("─".repeat(60)));

  for (const registeredTool of tools) {
    console.log(chalk.bold.white(registeredTool.name));
    console.log(chalk.dim(`  ${registeredTool.description}`));
    console.log();
  }
}
