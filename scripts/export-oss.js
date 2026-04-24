#!/usr/bin/env node

import path from "node:path";
import process from "node:process";
import {
  chmod,
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";

const DEFAULT_CONFIG = {
  include: [".env.example"],
  exclude: [
    ".git/**",
    ".git",
    "node_modules/**",
    "dist/**",
    ".recoryx/**",
    "data/**",
    "coverage/**",
    ".next/**",
    ".turbo/**",
    ".vercel/**",
    ".env",
    ".env.*",
    ".npmrc",
    "*.log",
    "**/*.log",
    "*.pem",
    "**/*.pem",
    "*.key",
    "**/*.key",
    "*.p12",
    "**/*.p12",
    "*.pfx",
    "**/*.pfx",
    "*.crt",
    "**/*.crt",
    "*.cer",
    "**/*.cer",
    ".DS_Store",
    "**/.DS_Store",
    "Thumbs.db",
    "**/Thumbs.db",
    "credentials*.json",
    "**/credentials*.json",
    "service-account*.json",
    "**/service-account*.json",
    "secret*",
    "**/secret*",
    "private*",
    "**/private*",
    "tmp/**",
    "temp/**"
  ],
  keepMarkdown: [
    "README*",
    "LICENSE*",
    "CHANGELOG*",
    "CONTRIBUTING*",
    "CODE_OF_CONDUCT*",
    "SECURITY*"
  ],
  replace: []
};

const TEXT_EXTENSIONS = new Set([
  ".c",
  ".cc",
  ".conf",
  ".cpp",
  ".css",
  ".csv",
  ".env",
  ".example",
  ".gitignore",
  ".graphql",
  ".h",
  ".html",
  ".ini",
  ".java",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".markdown",
  ".mjs",
  ".mts",
  ".sql",
  ".svg",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".xml",
  ".yaml",
  ".yml"
]);

const BINARY_EXTENSIONS = new Set([
  ".ai",
  ".avif",
  ".bmp",
  ".doc",
  ".docx",
  ".eot",
  ".epub",
  ".gif",
  ".gz",
  ".ico",
  ".jpeg",
  ".jpg",
  ".mov",
  ".mp3",
  ".mp4",
  ".otf",
  ".pdf",
  ".png",
  ".tar",
  ".ttf",
  ".wav",
  ".webm",
  ".webp",
  ".woff",
  ".woff2",
  ".zip"
]);

const SECRET_PATTERNS = [
  {
    pattern: /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/g,
    replacement: "[REDACTED_OPENAI_KEY]"
  },
  {
    pattern: /github_pat_[A-Za-z0-9_]{20,}/g,
    replacement: "[REDACTED_GITHUB_PAT]"
  },
  {
    pattern: /gh[pousr]_[A-Za-z0-9]{20,}/g,
    replacement: "[REDACTED_GITHUB_TOKEN]"
  },
  {
    pattern: /AKIA[0-9A-Z]{16}/g,
    replacement: "[REDACTED_AWS_ACCESS_KEY]"
  },
  {
    pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/g,
    replacement: "[REDACTED_SLACK_TOKEN]"
  },
  {
    pattern: /Bearer\s+[A-Za-z0-9._-]{20,}/g,
    replacement: "Bearer [REDACTED_TOKEN]"
  }
];

const GENERIC_SECRET_ASSIGNMENT =
  /^(\s*(?:export\s+)?[A-Z][A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASS|API_KEY|PRIVATE_KEY|ACCESS_KEY)[A-Z0-9_]*\s*=\s*)(.+)$/gm;

const patternCache = new Map();

main().catch((error) => {
  console.error(`\nExport failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sourceRoot = process.cwd();
  const repoName = path.basename(sourceRoot);
  const outputDir = path.resolve(sourceRoot, args.out ?? path.join("..", `${repoName}-oss`));
  const configPath = path.resolve(sourceRoot, args.config ?? "oss-export.config.json");
  const userConfig = await loadConfig(configPath);
  const config = mergeConfig(DEFAULT_CONFIG, userConfig);
  const outputRelative = relativeIfInside(outputDir, sourceRoot);

  if (outputDir === sourceRoot) {
    throw new Error("Output directory cannot be the repository root.");
  }

  if (outputRelative && outputRelative !== ".") {
    config.exclude.push(outputRelative, `${outputRelative}/**`);
  }

  await prepareOutputDirectory(outputDir, args.force, args.dryRun);

  const files = [];
  const stats = {
    copied: 0,
    skipped: 0,
    redactedFiles: 0,
    redactionCount: 0,
    replacementFiles: 0,
    replacementCount: 0,
    symlinksSkipped: 0
  };

  await collectFiles(sourceRoot, "", config, files, stats);

  if (args.dryRun) {
    printSummary({
      outputDir,
      configPath,
      usedConfig: Boolean(userConfig),
      stats,
      fileCount: files.length,
      dryRun: true
    });
    return;
  }

  for (const relativePath of files) {
    await copySanitizedFile(sourceRoot, outputDir, relativePath, config, stats);
  }

  printSummary({
    outputDir,
    configPath,
    usedConfig: Boolean(userConfig),
    stats,
    fileCount: files.length,
    dryRun: false
  });
}

function parseArgs(argv) {
  const args = {
    out: undefined,
    config: undefined,
    dryRun: false,
    force: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];

    if (value === "--out") {
      if (!argv[index + 1] || argv[index + 1].startsWith("--")) {
        throw new Error("Missing value for --out");
      }

      args.out = argv[index + 1];
      index += 1;
      continue;
    }

    if (value === "--config") {
      if (!argv[index + 1] || argv[index + 1].startsWith("--")) {
        throw new Error("Missing value for --config");
      }

      args.config = argv[index + 1];
      index += 1;
      continue;
    }

    if (value === "--dry-run") {
      args.dryRun = true;
      continue;
    }

    if (value === "--force") {
      args.force = true;
      continue;
    }

    if (value === "--help" || value === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${value}`);
  }

  if (!args.out && process.env.OSS_EXPORT_OUT) {
    args.out = process.env.OSS_EXPORT_OUT;
  }

  return args;
}

function printHelp() {
  console.log(`
Usage: node scripts/export-oss.js [options]

Options:
  --out <path>      Output directory (default: ../<repo>-oss)
  --config <path>   Config file (default: ./oss-export.config.json)
  --force           Delete an existing output directory first
  --dry-run         Show what would be exported without writing files
  --help, -h        Show this message
`);
}

async function loadConfig(configPath) {
  try {
    const raw = await readFile(configPath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw new Error(`Could not read config at ${configPath}`);
  }
}

function mergeConfig(baseConfig, userConfig) {
  if (!userConfig) {
    return structuredClone(baseConfig);
  }

  return {
    include: [...baseConfig.include, ...(Array.isArray(userConfig.include) ? userConfig.include : [])],
    exclude: [...baseConfig.exclude, ...(Array.isArray(userConfig.exclude) ? userConfig.exclude : [])],
    keepMarkdown: [
      ...baseConfig.keepMarkdown,
      ...(Array.isArray(userConfig.keepMarkdown) ? userConfig.keepMarkdown : [])
    ],
    replace: Array.isArray(userConfig.replace) ? userConfig.replace : []
  };
}

function relativeIfInside(targetPath, basePath) {
  const relativePath = path.relative(basePath, targetPath);

  if (!relativePath || relativePath === "") {
    return ".";
  }

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return null;
  }

  return toPosix(relativePath);
}

async function prepareOutputDirectory(outputDir, force, dryRun) {
  const outputStats = await statSafe(outputDir);

  if (!outputStats) {
    if (!dryRun) {
      await mkdir(outputDir, { recursive: true });
    }
    return;
  }

  if (!outputStats.isDirectory()) {
    throw new Error(`Output path exists and is not a directory: ${outputDir}`);
  }

  const entries = await readdir(outputDir);
  if (entries.length === 0) {
    return;
  }

  if (dryRun) {
    return;
  }

  if (!force) {
    throw new Error(`Output directory already exists and is not empty: ${outputDir}. Re-run with --force.`);
  }

  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });
}

async function collectFiles(sourceRoot, relativeDir, config, files, stats) {
  const absoluteDir = path.join(sourceRoot, relativeDir);
  const entries = await readdir(absoluteDir, { withFileTypes: true });

  for (const entry of entries) {
    const relativePath = toPosix(path.join(relativeDir, entry.name));

    if (entry.isSymbolicLink()) {
      stats.symlinksSkipped += 1;
      continue;
    }

    const forcedInclude = matchesAny(relativePath, config.include);

    if (entry.isDirectory()) {
      if (!forcedInclude && matchesAny(relativePath, config.exclude)) {
        continue;
      }

      await collectFiles(sourceRoot, relativePath, config, files, stats);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (!shouldIncludeFile(relativePath, forcedInclude, config)) {
      stats.skipped += 1;
      continue;
    }

    files.push(relativePath);
  }
}

function shouldIncludeFile(relativePath, forcedInclude, config) {
  if (forcedInclude) {
    return true;
  }

  if (matchesAny(relativePath, config.exclude)) {
    return false;
  }

  if (isMarkdownFile(relativePath) && !matchesAny(relativePath, config.keepMarkdown)) {
    return false;
  }

  return true;
}

async function copySanitizedFile(sourceRoot, outputDir, relativePath, config, stats) {
  const sourcePath = path.join(sourceRoot, relativePath);
  const destinationPath = path.join(outputDir, relativePath);
  const sourceStats = await stat(sourcePath);

  await mkdir(path.dirname(destinationPath), { recursive: true });

  const buffer = await readFile(sourcePath);
  if (!isProbablyTextFile(buffer, relativePath)) {
    await copyFile(sourcePath, destinationPath);
    await chmod(destinationPath, sourceStats.mode);
    stats.copied += 1;
    return;
  }

  let contents = buffer.toString("utf8");
  const secretResult = redactSecrets(contents);
  contents = secretResult.contents;

  const replaceResult = applyCustomReplacements(contents, config.replace);
  contents = replaceResult.contents;

  await writeFile(destinationPath, contents, "utf8");
  await chmod(destinationPath, sourceStats.mode);

  stats.copied += 1;
  stats.redactionCount += secretResult.count;
  stats.replacementCount += replaceResult.count;

  if (secretResult.count > 0) {
    stats.redactedFiles += 1;
  }

  if (replaceResult.count > 0) {
    stats.replacementFiles += 1;
  }
}

function redactSecrets(contents) {
  let next = contents;
  let count = 0;

  for (const rule of SECRET_PATTERNS) {
    next = next.replace(rule.pattern, () => {
      count += 1;
      return rule.replacement;
    });
  }

  next = next.replace(GENERIC_SECRET_ASSIGNMENT, (full, prefix, rawValue) => {
    const value = rawValue.trim();

    if (looksLikePlaceholder(value)) {
      return full;
    }

    count += 1;
    return `${prefix}[REDACTED_SECRET]`;
  });

  return { contents: next, count };
}

function looksLikePlaceholder(value) {
  const normalized = value.toLowerCase();

  return (
    normalized.includes("redacted") ||
    normalized.includes("example") ||
    normalized.includes("placeholder") ||
    normalized.includes("changeme") ||
    normalized.includes("your-") ||
    normalized.includes("replace") ||
    normalized.includes("dummy") ||
    normalized.includes("sample") ||
    normalized.includes("test") ||
    normalized === "" ||
    normalized === '""' ||
    normalized === "''"
  );
}

function applyCustomReplacements(contents, replacements) {
  let next = contents;
  let count = 0;

  for (const replacement of replacements) {
    if (!replacement || typeof replacement.pattern !== "string") {
      continue;
    }

    const flags = typeof replacement.flags === "string" ? replacement.flags : "g";
    const regex = new RegExp(replacement.pattern, flags);

    next = next.replace(regex, () => {
      count += 1;
      return typeof replacement.replacement === "string" ? replacement.replacement : "";
    });
  }

  return { contents: next, count };
}

function matchesAny(relativePath, patterns) {
  return patterns.some((pattern) => matchGlob(relativePath, pattern));
}

function matchGlob(relativePath, pattern) {
  const normalizedPath = toPosix(relativePath);
  const normalizedPattern = toPosix(pattern);
  const hasSlash = normalizedPattern.includes("/");
  const candidates = hasSlash
    ? [normalizedPath, `${normalizedPath}/`]
    : [path.posix.basename(normalizedPath), normalizedPath, `${normalizedPath}/`];

  let regex = patternCache.get(normalizedPattern);
  if (!regex) {
    regex = globToRegExp(normalizedPattern);
    patternCache.set(normalizedPattern, regex);
  }

  return candidates.some((candidate) => regex.test(candidate));
}

function globToRegExp(pattern) {
  let regex = "^";

  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];

    if (char === "*") {
      const next = pattern[index + 1];

      if (next === "*") {
        regex += ".*";
        index += 1;
      } else {
        regex += "[^/]*";
      }

      continue;
    }

    if (char === "?") {
      regex += "[^/]";
      continue;
    }

    regex += escapeRegExp(char);
  }

  regex += "$";
  return new RegExp(regex);
}

function escapeRegExp(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
}

function isMarkdownFile(relativePath) {
  const extension = path.extname(relativePath).toLowerCase();
  return extension === ".md" || extension === ".markdown";
}

function isProbablyTextFile(buffer, relativePath) {
  const extension = path.extname(relativePath).toLowerCase();

  if (TEXT_EXTENSIONS.has(extension) || path.posix.basename(relativePath).startsWith(".")) {
    return true;
  }

  if (BINARY_EXTENSIONS.has(extension)) {
    return false;
  }

  const sample = buffer.subarray(0, Math.min(buffer.length, 1024));
  let suspicious = 0;

  for (const byte of sample) {
    if (byte === 0) {
      return false;
    }

    const isPrintable = byte === 9 || byte === 10 || byte === 13 || (byte >= 32 && byte <= 126);
    if (!isPrintable) {
      suspicious += 1;
    }
  }

  return suspicious / Math.max(sample.length, 1) < 0.15;
}

function toPosix(filePath) {
  return filePath.split(path.sep).join(path.posix.sep);
}

async function statSafe(filePath) {
  try {
    return await stat(filePath);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

function printSummary({ outputDir, configPath, usedConfig, stats, fileCount, dryRun }) {
  const mode = dryRun ? "Dry run complete" : "Export complete";

  console.log(`\n${mode}`);
  console.log(`Output: ${outputDir}`);
  console.log(`Files selected: ${fileCount}`);
  console.log(`Files skipped by rules: ${stats.skipped}`);
  console.log(`Files copied: ${dryRun ? 0 : stats.copied}`);
  console.log(`Files with secret redactions: ${dryRun ? "n/a" : stats.redactedFiles}`);
  console.log(`Secret values redacted: ${dryRun ? "n/a" : stats.redactionCount}`);
  console.log(`Files with custom replacements: ${dryRun ? "n/a" : stats.replacementFiles}`);
  console.log(`Custom replacements applied: ${dryRun ? "n/a" : stats.replacementCount}`);

  if (stats.symlinksSkipped > 0) {
    console.log(`Symlinks skipped: ${stats.symlinksSkipped}`);
  }

  if (usedConfig) {
    console.log(`Config: ${configPath}`);
  }
}
