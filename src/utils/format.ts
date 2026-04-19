/**
 * Output formatting utilities for the CLI.
 *
 * Keeping display logic separate from search logic means we can
 * later add JSON output, markdown output, or pipe-friendly formats
 * without touching the core engine.
 */

import chalk from "chalk";
import type { SearchResponse, SearchResult } from "../types/index.js";

/** Format a score as a percentage with color coding */
function formatScore(score: number): string {
  const pct = (score * 100).toFixed(1);
  if (score >= 0.85) return chalk.green(`${pct}%`);
  if (score >= 0.70) return chalk.yellow(`${pct}%`);
  return chalk.red(`${pct}%`);
}

function formatPercent(score: number): string {
  return `${(score * 100).toFixed(1)}%`;
}

function formatComparisonLine(
  label: string,
  results: SearchResult[],
  scoreSelector: (result: SearchResult) => number
): void {
  const topResults = results
    .slice(0, 3)
    .filter((result) => scoreSelector(result) > 0);

  const top = results
    .slice(0, 3)
    .map((result, index) => {
      const source = `${result.chunk.source}#${result.chunk.chunkIndex + 1}`;
      return `${index + 1}. ${source} (${formatPercent(scoreSelector(result))})`;
    })
    .join("  |  ");

  console.log(
    chalk.dim(`  ${label.padEnd(7)} ${topResults.length > 0 ? top : "no matches"}`)
  );
}

/** Truncate text to a max length, adding ellipsis if needed */
function truncate(text: string, maxLen: number = 200): string {
  const clean = text.replace(/\n/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen) + "…";
}

/** Pretty-print search results to the terminal */
export function printResults(query: string, response: SearchResponse): void {
  const { results, comparison, metadata } = response;

  console.log();
  console.log(
    chalk.bold.cyan("🔍 Query: ") + chalk.white(`"${query}"`)
  );
  console.log(
    chalk.dim(
      `  mode: ${metadata.mode.toUpperCase()}  candidates: ${metadata.candidateCount}/${metadata.totalChunks}`
    )
  );
  if (metadata.graphApplied) {
    console.log(
      chalk.dim(
        `  graph: seeds ${metadata.graphSeedCount}  expanded +${metadata.graphExpandedCount}`
      )
    );
  }
  if (metadata.rerankApplied) {
    console.log(
      chalk.dim(
        `  rerank: ${metadata.rerankModel}  top ${metadata.rerankCandidateCount}`
      )
    );
  }
  console.log(chalk.dim("─".repeat(60)));

  if (results.length === 0) {
    console.log(chalk.yellow("  No results found."));
    console.log();
    return;
  }

  for (let i = 0; i < results.length; i++) {
    const {
      chunk,
      similarity,
      recency,
      importance,
      vectorScore,
      keywordScore,
      graphProximity,
      score: hybridScore,
      rerankScore,
      finalScore,
      similarityContribution,
      recencyContribution,
      importanceContribution,
      graphContribution,
      vectorContribution,
      keywordContribution,
    } = results[i];
    const rank = chalk.bold.white(`#${i + 1}`);
    const score = formatScore(finalScore);
    const source = chalk.dim(chunk.source);
    const chunkInfo = chalk.dim(
      `chunk ${chunk.chunkIndex + 1}/${chunk.totalChunks}`
    );
    const tags =
      chunk.tags.length > 0
        ? chalk.magenta(` [${chunk.tags.join(", ")}]`)
        : "";

    console.log(`  ${rank}  ${score}  ${source} ${chunkInfo}${tags}`);
    if (rerankScore !== null) {
      console.log(
        chalk.dim(
          `      final  = ${formatPercent(finalScore)} rerank | ${formatPercent(hybridScore)} retrieved hybrid`
        )
      );
    }
    console.log(
      chalk.dim(
        `      hybrid = ${formatPercent(vectorContribution)} vector + ${formatPercent(keywordContribution)} keyword`
      )
    );
    console.log(
      chalk.dim(
        `      vector = ${formatPercent(similarityContribution)} sim + ${formatPercent(recencyContribution)} recency + ${formatPercent(importanceContribution)} importance`
      )
    );
    if (graphContribution > 0 || graphProximity > 0) {
      console.log(
        chalk.dim(
          `      graph  = ${formatPercent(graphContribution)} proximity | ${formatPercent(graphProximity)} raw proximity`
        )
      );
    }
    console.log(
      chalk.dim(
        `      raw    = ${formatPercent(vectorScore)} vector | ${formatPercent(keywordScore)} keyword | ${formatPercent(similarity)} sim | ${formatPercent(recency)} recency | ${formatPercent(importance)} importance`
      )
    );
    console.log(`      ${chalk.white(truncate(chunk.text))}`);
    console.log();
  }

  console.log(chalk.bold.cyan("📊 Comparison"));
  formatComparisonLine("Vector", comparison.vector, (result) => result.vectorScore);
  formatComparisonLine("Keyword", comparison.keyword, (result) => result.keywordScore);
  formatComparisonLine("Hybrid", comparison.hybrid, (result) => result.score);
  if (metadata.graphApplied) {
    formatComparisonLine("Graph", comparison.graph, (result) => result.score);
  }
  if (metadata.rerankApplied) {
    formatComparisonLine(
      "Rerank",
      comparison.reranked,
      (result) => result.finalScore
    );
  }
  console.log();

  console.log(
    chalk.dim(`  ${results.length} result${results.length === 1 ? "" : "s"} returned`)
  );
  console.log();
}
