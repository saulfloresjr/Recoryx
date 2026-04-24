import chalk from "chalk";
import { parseCorpusSelection, selectionLabel } from "../../corpus/index.js";
import {
  findResumeContextSnapshot,
  type ContextSnapshot,
} from "../../context/history.js";
import { collectGitContext } from "../../git/index.js";
import { loadConfig } from "../../utils/config.js";

interface ResumeCommandOptions {
  corpus?: string;
}

function printList(label: string, items: string[]): void {
  if (items.length === 0) return;

  console.log(chalk.bold.cyan(label));
  for (const item of items) {
    console.log(`  - ${item}`);
  }
  console.log();
}

function formatTimestamp(value: string): string {
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) {
    return value;
  }

  return timestamp.toLocaleString();
}

function diffList(current: string[], previous: string[]): string[] {
  const previousSet = new Set(previous);
  return current.filter((item) => !previousSet.has(item));
}

function printCurrentDrift(
  snapshot: ContextSnapshot,
  currentBranch: string | null,
  currentChangedFiles: string[],
  currentRecentCommits: string[]
): void {
  const branchChanged = snapshot.summary.branchName !== currentBranch;
  const newChangedFiles = diffList(currentChangedFiles, snapshot.summary.changedFiles);
  const newCommits = diffList(currentRecentCommits, snapshot.summary.recentCommits);

  console.log(chalk.bold.cyan("Current Drift"));

  if (!branchChanged && newChangedFiles.length === 0 && newCommits.length === 0) {
    console.log("  No major drift from the saved snapshot.");
    console.log();
    return;
  }

  if (branchChanged) {
    console.log(
      `  Branch: ${snapshot.summary.branchName ?? "none"} -> ${currentBranch ?? "none"}`
    );
  }

  if (newChangedFiles.length > 0) {
    console.log(chalk.dim("  New Changed Files"));
    for (const file of newChangedFiles.slice(0, 8)) {
      console.log(`    - ${file}`);
    }
  }

  if (newCommits.length > 0) {
    console.log(chalk.dim("  New Commits"));
    for (const commit of newCommits.slice(0, 5)) {
      console.log(`    - ${commit}`);
    }
  }

  console.log();
}

export async function resumeCommand(
  options: ResumeCommandOptions = {}
): Promise<void> {
  const config = loadConfig();
  const corpus = parseCorpusSelection(options.corpus, "project");
  const scope = selectionLabel(corpus);
  const snapshot = await findResumeContextSnapshot(config.contextHistoryPath, scope);

  if (!snapshot) {
    console.log();
    console.log(chalk.yellow(`  No saved context snapshot found for corpus ${scope}.`));
    console.log(
      chalk.dim(
        `  Run ${scope === "all" ? "recoryx context --corpus all" : `recoryx context --corpus ${scope}`} first to save a resumable snapshot.`
      )
    );
    console.log();
    return;
  }

  const git = await collectGitContext(config.projectDir);

  console.log();
  console.log(
    chalk.bold.cyan("⏯ Resume") +
      chalk.dim(` [${scope}]`) +
      chalk.white(` ${formatTimestamp(snapshot.createdAt)}`)
  );
  console.log(chalk.dim("─".repeat(60)));
  console.log(chalk.dim(`  saved query: ${snapshot.query}`));
  console.log();
  console.log(`  ${snapshot.summary.answer}`);
  console.log();

  printCurrentDrift(snapshot, git.branchName, git.changedFiles, git.recentCommits);
  printList("Next Actions", snapshot.summary.nextActions);
  printList("Blockers", snapshot.summary.blockers);

  if (snapshot.summary.branchName) {
    console.log(chalk.bold.cyan("Branch"));
    console.log(`  ${snapshot.summary.branchName}`);
    console.log();
  }

  printList("Changed Files", snapshot.summary.changedFiles);
  printList("Recent Commits", snapshot.summary.recentCommits);
  printList("Relevant Files", snapshot.summary.relevantFiles);
  printList("Relevant Notes", snapshot.summary.relevantNotes);
  printList("Recent Files", snapshot.summary.recentFiles);
  printList("Connected Concepts", snapshot.summary.connectedConcepts);
}
