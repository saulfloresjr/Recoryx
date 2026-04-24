import chalk from "chalk";
import { loadCorpusSearchState, parseCorpusSelection } from "../../corpus/index.js";
import { loadConfig } from "../../utils/config.js";

function normalizeInput(value: string): string {
  return value.trim().toLowerCase();
}

function matchesSource(chunkSource: string, filter: string): boolean {
  const normalizedSource = normalizeInput(chunkSource);
  const normalizedFilter = normalizeInput(filter);

  return (
    normalizedSource === normalizedFilter ||
    normalizedSource.endsWith(`/${normalizedFilter}`) ||
    normalizedSource.includes(normalizedFilter)
  );
}

function truncate(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength)}…`;
}

export async function chunksCommand(
  sourceFilter?: string,
  limit?: number,
  textLength: number = 500,
  corpusInput?: string
): Promise<void> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(corpusInput, "project");
  const { store } = await loadCorpusSearchState(config, corpus);

  if (store.chunks.length === 0) {
    console.log();
    console.log(
      chalk.yellow("  No indexed chunks found. Run ") +
        chalk.cyan("recoryx index") +
        chalk.yellow(" first.")
    );
    console.log();
    return;
  }

  const filtered = sourceFilter
    ? store.chunks.filter((chunk) => matchesSource(chunk.source, sourceFilter))
    : store.chunks;

  const displayChunks = [...filtered].sort((a, b) => {
    const sourceCompare = a.source.localeCompare(b.source);
    if (sourceCompare !== 0) return sourceCompare;
    return a.chunkIndex - b.chunkIndex;
  });

  const visibleChunks =
    typeof limit === "number" && Number.isFinite(limit) && limit > 0
      ? displayChunks.slice(0, limit)
      : displayChunks;

  console.log();
  console.log(chalk.bold.cyan("🧩 Chunks"));
  console.log(
      chalk.dim(
        sourceFilter
          ? `  filter: "${sourceFilter}"  showing ${visibleChunks.length}/${filtered.length}`
          : `  corpus: ${corpus}  showing ${visibleChunks.length}/${store.chunks.length}`
      )
    );
  console.log(chalk.dim("─".repeat(60)));

  if (visibleChunks.length === 0) {
    console.log(chalk.yellow("  No matching chunks found."));
    console.log();
    return;
  }

  for (const chunk of visibleChunks) {
    const header = [
      chalk.bold.white(chunk.source),
      chalk.dim(`chunk ${chunk.chunkIndex + 1}/${chunk.totalChunks}`),
      chalk.dim(chunk.sourceType),
      chalk.dim(chunk.corpus),
      chalk.magenta(`id ${chunk.id}`),
    ].join("  ");

    const meta = [
      `tags: ${chunk.tags.length > 0 ? chunk.tags.join(", ") : "-"}`,
      `importance: ${chunk.importance.toFixed(2)}`,
      `modified: ${chunk.modifiedAt}`,
      `related: ${chunk.relatedSources.length > 0 ? chunk.relatedSources.join(", ") : "-"}`,
    ].join("  | ");

    console.log(`  ${header}`);
    console.log(chalk.dim(`    ${meta}`));
    console.log(`    ${truncate(chunk.text, textLength)}`);
    console.log();
  }

  if (visibleChunks.length < filtered.length) {
    console.log(
      chalk.dim(
        `  ${filtered.length - visibleChunks.length} more chunk(s) hidden by the limit.`
      )
    );
    console.log();
  }
}
