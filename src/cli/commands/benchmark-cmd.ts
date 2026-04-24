import chalk from "chalk";
import { loadCorpusSearchState, parseCorpusSelection } from "../../corpus/index.js";
import { OpenAIEmbedder } from "../../embed/index.js";
import { searchWithEmbedding, selectSearchCandidates } from "../../search/index.js";
import { loadConfig } from "../../utils/config.js";

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function elapsedMs(start: bigint, end: bigint): number {
  return Number(end - start) / 1_000_000;
}

export async function benchmarkCommand(
  query: string,
  repeats: number,
  topK?: number,
  corpusInput?: string
): Promise<void> {
  const config = loadConfig();
  const k = topK || config.topK;
  const corpus = parseCorpusSelection(corpusInput, "project");

  const { store, annIndex } = await loadCorpusSearchState(config, corpus);

  if (store.chunks.length === 0) {
    console.log();
    console.log(
      chalk.yellow("  No indexed context found. Run ") +
        chalk.cyan("recoryx index") +
        chalk.yellow(" first.")
    );
    console.log();
    return;
  }

  const embedder = new OpenAIEmbedder(config.apiKey, config.embeddingModel);
  const queryEmbedding = await embedder.embed(query);
  const ranking = {
    alpha: config.alpha,
    beta: config.beta,
    gamma: config.gamma,
    delta: config.delta,
    recencyHalfLifeDays: config.recencyHalfLifeDays,
    hybridLambda: config.hybridLambda,
  };

  const exactTimings: number[] = [];
  const annTimings: number[] = [];

  let exactResponse = searchWithEmbedding(
    query,
    queryEmbedding,
    store.chunks,
    k,
    ranking,
    {
      mode: "exact",
      candidateCount: store.chunks.length,
      totalChunks: store.chunks.length,
      graphApplied: false,
      graphSeedCount: 0,
      graphExpandedCount: 0,
      rerankApplied: false,
      rerankModel: null,
      rerankCandidateCount: 0,
    }
  );

  let annCandidates = selectSearchCandidates(
    query,
    queryEmbedding,
    store.chunks,
    annIndex,
    k,
    config.annProbeCount
  );
  let annResponse = searchWithEmbedding(
    query,
    queryEmbedding,
    annCandidates.chunks,
    k,
    ranking,
    {
      mode: annCandidates.mode,
      candidateCount: annCandidates.chunks.length,
      totalChunks: store.chunks.length,
      graphApplied: false,
      graphSeedCount: 0,
      graphExpandedCount: 0,
      rerankApplied: false,
      rerankModel: null,
      rerankCandidateCount: 0,
    }
  );

  for (let i = 0; i < repeats; i++) {
    let start = process.hrtime.bigint();
    exactResponse = searchWithEmbedding(
      query,
      queryEmbedding,
      store.chunks,
      k,
      ranking,
      {
        mode: "exact",
        candidateCount: store.chunks.length,
        totalChunks: store.chunks.length,
        graphApplied: false,
        graphSeedCount: 0,
        graphExpandedCount: 0,
        rerankApplied: false,
        rerankModel: null,
        rerankCandidateCount: 0,
      }
    );
    let end = process.hrtime.bigint();
    exactTimings.push(elapsedMs(start, end));

    start = process.hrtime.bigint();
    annCandidates = selectSearchCandidates(
      query,
      queryEmbedding,
      store.chunks,
      annIndex,
      k,
      config.annProbeCount
    );
    annResponse = searchWithEmbedding(
      query,
      queryEmbedding,
      annCandidates.chunks,
      k,
      ranking,
      {
        mode: annCandidates.mode,
        candidateCount: annCandidates.chunks.length,
        totalChunks: store.chunks.length,
        graphApplied: false,
        graphSeedCount: 0,
        graphExpandedCount: 0,
        rerankApplied: false,
        rerankModel: null,
        rerankCandidateCount: 0,
      }
    );
    end = process.hrtime.bigint();
    annTimings.push(elapsedMs(start, end));
  }

  const exactIds = new Set(exactResponse.results.map((result) => result.chunk.id));
  const annIds = new Set(annResponse.results.map((result) => result.chunk.id));
  const overlap = [...annIds].filter((id) => exactIds.has(id)).length;
  const overlapPct = exactIds.size === 0 ? 0 : (overlap / exactIds.size) * 100;

  console.log();
  console.log(chalk.bold.cyan("⚡ Benchmark") + chalk.white(` "${query}"`));
  console.log(chalk.dim("─".repeat(60)));
  console.log(chalk.dim(`  repeats: ${repeats}  top-k: ${k}`));
  console.log();
  console.log(chalk.bold("  Mode      Candidates   Avg ms   Top result"));
  console.log(
    `  ${"Exact".padEnd(9)} ${String(store.chunks.length).padEnd(12)} ${average(exactTimings)
      .toFixed(2)
      .padEnd(8)} ${exactResponse.results[0]?.chunk.source ?? "-"}`
  );
  console.log(
    `  ${annResponse.metadata.mode.toUpperCase().padEnd(9)} ${String(annResponse.metadata.candidateCount).padEnd(12)} ${average(annTimings)
      .toFixed(2)
      .padEnd(8)} ${annResponse.results[0]?.chunk.source ?? "-"}`
  );
  console.log();
  console.log(
    chalk.dim(
      `  overlap@${k}: ${overlap}/${exactIds.size} (${overlapPct.toFixed(1)}%)`
    )
  );
  console.log();
}
