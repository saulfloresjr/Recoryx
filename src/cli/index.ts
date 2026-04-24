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
import { benchmarkCommand } from "./commands/benchmark-cmd.js";
import { chunksCommand } from "./commands/chunks-cmd.js";
import { contextCommand } from "./commands/context-cmd.js";
import { indexCommand } from "./commands/index-cmd.js";
import { searchCommand } from "./commands/search-cmd.js";

const program = new Command();

program
  .name("recoryx")
  .description("Local context-aware retrieval assistant over notes and workspace files")
  .version("0.1.0");

program
  .command("index")
  .description("Ingest notes from the configured directory")
  .option("-d, --dir <path>", "Override the notes directory")
  .action(async (options) => {
    try {
      await indexCommand(options.dir);
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

program
  .command("search <query>")
  .description("Search indexed context with a natural language query")
  .option("-k, --top-k <number>", "Number of results to return", "5")
  .action(async (query: string, options) => {
    try {
      await searchCommand(query, parseInt(options.topK, 10));
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

program
  .command("benchmark <query>")
  .description("Compare exact search against ANN search")
  .option("-k, --top-k <number>", "Number of results to compare", "5")
  .option("-r, --repeats <number>", "Benchmark repetitions", "20")
  .action(async (query: string, options) => {
    try {
      await benchmarkCommand(
        query,
        parseInt(options.repeats, 10),
        parseInt(options.topK, 10)
      );
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

program
  .command("chunks [source]")
  .description("Print indexed chunks for auditing")
  .option("-l, --limit <number>", "Maximum number of chunks to print")
  .option("-t, --text-length <number>", "Truncate chunk text to this length", "500")
  .action(async (source: string | undefined, options) => {
    try {
      const limit = options.limit ? parseInt(options.limit, 10) : undefined;
      await chunksCommand(source, limit, parseInt(options.textLength, 10));
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

program
  .command("context [query]")
  .description("Summarize current work context across notes and workspace")
  .option("--since-last", "Show changes since the previous saved snapshot for this query")
  .option("--no-save-snapshot", "Do not save this context run into local history")
  .action(async (query: string | undefined, options) => {
    try {
      await contextCommand(query, {
        sinceLast: Boolean(options.sinceLast),
        saveSnapshot: options.saveSnapshot,
      });
    } catch (err) {
      console.error(chalk.red(`\n✗ Error: ${(err as Error).message}\n`));
      process.exit(1);
    }
  });

program.parse();
