#!/usr/bin/env node

/**
 * Recoryx CLI — the main entry point.
 *
 * Commands:
 *   recoryx index    Ingest notes and workspace files
 *   recoryx search   Search indexed context with a natural language query
 *
 * Design decision: We use commander for CLI parsing because it's mature,
 * lightweight, and handles help text automatically. The alternative was
 * hand-rolling arg parsing, but commander adds ~30KB and saves a lot of
 * edge-case handling.
 */

import { Command } from "commander";
import chalk from "chalk";
import { agentCommand } from "./commands/agent-cmd.js";
import { approvalsCommand } from "./commands/approvals-cmd.js";
import { approveCommand } from "./commands/approve-cmd.js";
import { benchmarkCommand } from "./commands/benchmark-cmd.js";
import { chunksCommand } from "./commands/chunks-cmd.js";
import { contextCommand } from "./commands/context-cmd.js";
import { denyCommand } from "./commands/deny-cmd.js";
import { indexCommand } from "./commands/index-cmd.js";
import { jobsCommand } from "./commands/jobs-cmd.js";
import { resumeCommand } from "./commands/resume-cmd.js";
import { resumeWorkflowCommand } from "./commands/resume-workflow-cmd.js";
import { runJobsCommand } from "./commands/run-jobs-cmd.js";
import { searchCommand } from "./commands/search-cmd.js";
import { traceCommand } from "./commands/trace-cmd.js";
import { toolsCommand } from "./commands/tools-cmd.js";
import { workflowsCommand } from "./commands/workflows-cmd.js";

const program = new Command();

function helpExamples(lines: string[]): string {
  return `\nExamples:\n${lines.map((line) => `  ${line}`).join("\n")}\n`;
}

program
  .name("recoryx")
  .description("Local context-aware retrieval assistant over notes and workspace files")
  .version("0.1.0");

program.addHelpText(
  "after",
  helpExamples([
    "recoryx index core",
    "recoryx index project",
    'recoryx agent "what was I working on?"',
    "recoryx approvals",
    "recoryx jobs",
    "recoryx workflows",
    "recoryx trace <id>",
    'recoryx search "phase 8 snapshots" --corpus project',
    'recoryx search "belief identity behavior" --corpus core',
    "recoryx tools",
    'recoryx context "what was I working on?"',
    "recoryx resume",
    "recoryx resume-workflow",
    'recoryx context "what matters right now?" --corpus all --since-last',
    "recoryx chunks --corpus project",
  ])
);

const indexProgram = program
  .command("index [corpus]")
  .description("Ingest and embed a corpus (core or project)")
  .option("-d, --dir <path>", "Override the notes directory")
  .action(async (corpus: string | undefined, options) => {
    try {
      await indexCommand(corpus, options.dir);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

indexProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx index core",
    "recoryx index core --dir ./data/philosophy",
    "recoryx index project",
    "recoryx index project --dir ./client-workspace",
  ])
);

const searchProgram = program
  .command("search <query>")
  .description("Search indexed context with a natural language query")
  .option("-k, --top-k <number>", "Number of results to return", "5")
  .option("--corpus <name>", "Corpus to search: core, project, or all", "project")
  .action(async (query: string, options) => {
    try {
      await searchCommand(query, parseInt(options.topK, 10), options.corpus);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

searchProgram.addHelpText(
  "after",
  helpExamples([
    'recoryx search "phase 8 context snapshots"',
    'recoryx search "belief identity behavior" --corpus core',
    'recoryx search "belief phase 8 workstream memory" --corpus all',
  ])
);

const benchmarkProgram = program
  .command("benchmark <query>")
  .description("Compare exact search against ANN search")
  .option("-k, --top-k <number>", "Number of results to compare", "5")
  .option("-r, --repeats <number>", "Benchmark repetitions", "20")
  .option("--corpus <name>", "Corpus to benchmark: core, project, or all", "project")
  .action(async (query: string, options) => {
    try {
      await benchmarkCommand(
        query,
        parseInt(options.repeats, 10),
        parseInt(options.topK, 10),
        options.corpus
      );
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

benchmarkProgram.addHelpText(
  "after",
  helpExamples([
    'recoryx benchmark "phase 8 context snapshots" --corpus project',
    'recoryx benchmark "belief identity behavior" --corpus core',
  ])
);

const chunksProgram = program
  .command("chunks [source]")
  .description("Print indexed chunks for auditing")
  .option("-l, --limit <number>", "Maximum number of chunks to print")
  .option("-t, --text-length <number>", "Truncate chunk text to this length", "500")
  .option("--corpus <name>", "Corpus to inspect: core, project, or all", "project")
  .action(async (source: string | undefined, options) => {
    try {
      const limit = options.limit ? parseInt(options.limit, 10) : undefined;
      await chunksCommand(source, limit, parseInt(options.textLength, 10), options.corpus);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

chunksProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx chunks --corpus project",
    "recoryx chunks belief.md --corpus core",
    "recoryx chunks src/cli/index.ts --corpus project --limit 5",
  ])
);

const agentProgram = program
  .command("agent <query>")
  .description("Route a natural-language request to the right Recoryx workflow")
  .option("--corpus <name>", "Corpus scope for routing: core, project, or all", "project")
  .option("-k, --top-k <number>", "Number of search results when routed to search", "5")
  .option("--since-last", "Pass through snapshot diffing when routed to context")
  .option("--no-save-snapshot", "Do not save a snapshot when routed to context")
  .option("--allow-write", "Reserved for future write-capable routes", false)
  .action(async (query: string, options) => {
    try {
      await agentCommand(query, {
        corpus: options.corpus,
        topK: parseInt(options.topK, 10),
        sinceLast: Boolean(options.sinceLast),
        saveSnapshot: options.saveSnapshot,
        allowWrite: Boolean(options.allowWrite),
      });
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

agentProgram.addHelpText(
  "after",
  helpExamples([
    'recoryx agent "what was I working on?"',
    'recoryx agent "what matters right now?" --corpus all',
    'recoryx agent "belief identity behavior" --corpus core',
    'recoryx agent "show me the available commands"',
  ])
);

const approvalsProgram = program
  .command("approvals")
  .description("List approval requests for write-capable actions")
  .option(
    "--status <status>",
    "Filter by status: pending, approved, denied, executed, or failed"
  )
  .action(async (options) => {
    try {
      await approvalsCommand(options.status);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

approvalsProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx approvals",
    "recoryx approvals --status pending",
  ])
);

const approveProgram = program
  .command("approve <id>")
  .description("Approve a pending request and execute its action")
  .option("--note <text>", "Optional note explaining the approval")
  .option("--background", "Queue the approved action as a background job")
  .action(async (id: string, options) => {
    try {
      await approveCommand(id, options.note, Boolean(options.background));
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

approveProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx approve <request-id>",
    "recoryx approve <request-id> --background",
  ])
);

const denyProgram = program
  .command("deny <id>")
  .description("Deny a pending approval request")
  .option("--note <text>", "Optional note explaining the denial")
  .action(async (id: string, options) => {
    try {
      await denyCommand(id, options.note);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

denyProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx deny <request-id>",
  ])
);

const jobsProgram = program
  .command("jobs")
  .description("List background jobs")
  .option("--status <status>", "Filter by status: queued, running, completed, or failed")
  .action(async (options) => {
    try {
      await jobsCommand(options.status);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

jobsProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx jobs",
    "recoryx jobs --status queued",
  ])
);

const runJobsProgram = program
  .command("run-jobs")
  .description("Run queued background jobs")
  .option("--limit <number>", "Maximum number of queued jobs to run")
  .action(async (options) => {
    try {
      const limit = options.limit ? parseInt(options.limit, 10) : undefined;
      await runJobsCommand(limit);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

runJobsProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx run-jobs",
    "recoryx run-jobs --limit 1",
  ])
);

const contextProgram = program
  .command("context [query]")
  .description("Summarize current work context across notes and workspace")
  .option("--corpus <name>", "Corpus to summarize: core, project, or all", "project")
  .option("--since-last", "Show changes since the previous saved snapshot for this query")
  .option("--no-save-snapshot", "Do not save this context run into local history")
  .action(async (query: string | undefined, options) => {
    try {
      await contextCommand(query, {
        corpus: options.corpus,
        sinceLast: Boolean(options.sinceLast),
        saveSnapshot: options.saveSnapshot,
      });
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

contextProgram.addHelpText(
  "after",
  helpExamples([
    'recoryx context "what was I working on?"',
    'recoryx context "what was I working on?" --since-last',
    'recoryx context "what matters right now?" --corpus all',
    'recoryx context "what changed in ranking?" --corpus project --no-save-snapshot',
  ])
);

const resumeProgram = program
  .command("resume")
  .description("Resume from the most recent saved workstream snapshot")
  .option("--corpus <name>", "Snapshot scope to resume: core, project, or all", "project")
  .action(async (options) => {
    try {
      await resumeCommand({ corpus: options.corpus });
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

resumeProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx resume",
    "recoryx resume --corpus project",
    "recoryx resume --corpus all",
  ])
);

const resumeWorkflowProgram = program
  .command("resume-workflow")
  .description("Run the LangGraph-based recovery workflow for the latest saved snapshot")
  .option("--corpus <name>", "Snapshot scope to recover: core, project, or all", "project")
  .option("--continue <id>", "Continue or rerun from a previously persisted workflow run id")
  .action(async (options) => {
    try {
      await resumeWorkflowCommand({ corpus: options.corpus, continueId: options.continue });
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

resumeWorkflowProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx resume-workflow",
    "recoryx resume-workflow --corpus project",
    "recoryx resume-workflow --corpus all",
    "recoryx resume-workflow --continue <workflow-id>",
  ])
);

const workflowsProgram = program
  .command("workflows [id]")
  .description("Inspect persisted workflow runs")
  .action(async (id: string | undefined) => {
    try {
      await workflowsCommand(id);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

workflowsProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx workflows",
    "recoryx workflows <workflow-id>",
  ])
);

const traceProgram = program
  .command("trace <id>")
  .description("Inspect persisted trace events for an agent or workflow run")
  .action(async (id: string) => {
    try {
      await traceCommand(id);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

traceProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx trace <agent-trace-id>",
    "recoryx trace <workflow-id>",
  ])
);

const toolsProgram = program
  .command("tools")
  .description("List the registered LangChain tools for Recoryx workflows")
  .action(async () => {
    try {
      await toolsCommand();
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

toolsProgram.addHelpText(
  "after",
  helpExamples([
    "recoryx tools",
  ])
);

program.parse();
