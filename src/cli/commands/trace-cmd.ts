import chalk from "chalk";
import { listTraceEvents } from "../../agents/tracing/store.js";
import { loadConfig } from "../../utils/config.js";

export async function traceCommand(subjectId: string): Promise<void> {
  const config = loadConfig();
  const events = await listTraceEvents(config.tracesPath, subjectId);

  console.log();
  console.log(chalk.bold.cyan("🛰 Trace"));
  console.log(chalk.dim("─".repeat(60)));

  if (events.length === 0) {
    console.log(chalk.yellow(`  No trace events found for ${subjectId}.`));
    console.log();
    return;
  }

  for (const event of events) {
    console.log(chalk.bold.white(event.type));
    console.log(chalk.dim(`  ${event.subjectType}  ${event.timestamp}`));
    console.log(chalk.dim(`  ${JSON.stringify(event.payload)}`));
    console.log();
  }
}
