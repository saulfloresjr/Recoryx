import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GitContext } from "../types/index.js";

const execFileAsync = promisify(execFile);

function parseLines(raw: string | null): string[] {
  if (!raw) return [];

  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeStatusPath(rawPath: string): string {
  const renamedParts = rawPath.split(" -> ");
  return renamedParts[renamedParts.length - 1]?.trim() ?? rawPath.trim();
}

function parseChangedFiles(raw: string | null): string[] {
  if (!raw) return [];

  return raw
    .split("\n")
    .filter((line) => line.length >= 4)
    .map((line) => normalizeStatusPath(line.slice(3).trim()))
    .filter(Boolean);
}

async function runGit(args: string[], cwd: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("git", args, { cwd });
    return stdout;
  } catch {
    return null;
  }
}

export async function collectGitContext(
  cwd: string,
  recentCommitCount: number = 5
): Promise<GitContext> {
  const repoRoot = (await runGit(["rev-parse", "--show-toplevel"], cwd))?.trim();
  if (!repoRoot) {
    return {
      branchName: null,
      changedFiles: [],
      recentCommits: [],
    };
  }

  const [branchRaw, headHash, statusOutput, commitsOutput] = await Promise.all([
    runGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot),
    runGit(["rev-parse", "--short", "HEAD"], repoRoot),
    runGit(["status", "--porcelain", "--untracked-files=all"], repoRoot),
    runGit(["log", "--pretty=format:%h %s", "-n", String(recentCommitCount)], repoRoot),
  ]);

  const trimmedBranch = branchRaw?.trim() ?? null;
  const trimmedHeadHash = headHash?.trim() ?? null;
  const branchName =
    trimmedBranch === "HEAD" && trimmedHeadHash
      ? `detached at ${trimmedHeadHash}`
      : trimmedBranch;

  return {
    branchName: branchName || null,
    changedFiles: parseChangedFiles(statusOutput),
    recentCommits: parseLines(commitsOutput),
  };
}
