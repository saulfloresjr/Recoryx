/**
 * File ingestion module.
 *
 * Reads supported note files from a directory and converts them into Document objects.
 * Supports plain text, docs, structured text, HTML, EPUB, JSON, and source files.
 *
 * Design decision: We read files eagerly and in full. For a personal notes
 * system this is fine — we're talking hundreds of files, not millions.
 * If this ever needs to scale, the Document interface stays the same;
 * only the reader implementation changes.
 */

import { readdir, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { extractTextFromFile, NOTE_EXTENSIONS, WORKSPACE_EXTENSIONS } from "./extract.js";
import type { CorpusName, Document } from "../types/index.js";
const DEFAULT_IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  ".git",
  ".recoryx",
  ".next",
  "coverage",
]);
const DEFAULT_IMPORTANCE = 0.5;
const DEFAULT_MAX_FILE_BYTES = 10_000_000;

interface ReadDocumentsOptions {
  corpus: CorpusName;
  sourceType: "note" | "workspace";
  recursive: boolean;
  supportedExtensions: Set<string>;
  ignoredDirs?: Set<string>;
  ignoredRelativeDirs?: Set<string>;
  maxFileBytes?: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function parseImportanceValue(raw: string | undefined): number {
  if (!raw) return DEFAULT_IMPORTANCE;

  const value = Number.parseFloat(raw.trim());
  if (!Number.isFinite(value)) return DEFAULT_IMPORTANCE;

  // Accept either a normalized 0..1 score or a simple 1..5 priority scale.
  if (value > 1) {
    return clamp01(value / 5);
  }

  return clamp01(value);
}

/**
 * Extract tags from YAML-style frontmatter.
 *
 * Supports:
 *   tags: [tag1, tag2]
 *   tags: tag1, tag2
 *   tags:
 *     - tag1
 *     - tag2
 *
 * This is intentionally simple — not a full YAML parser.
 * Handles the common cases for personal notes.
 */
function parseFrontmatterList(frontmatter: string, key: string): string[] {
  const inlineMatch = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  if (inlineMatch) {
    return inlineMatch[1]
      .replace(/[\[\]]/g, "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
  }

  const listMatch = frontmatter.match(
    new RegExp(`^${key}:\\s*\\n((?:\\s+-\\s+.+\\n?)+)`, "m")
  );
  if (listMatch) {
    return listMatch[1]
      .split("\n")
      .map((line) => line.replace(/^\s+-\s+/, "").trim())
      .filter(Boolean);
  }

  return [];
}

function extractFrontmatter(content: string): {
  tags: string[];
  importance: number;
  relatedSources: string[];
} {
  // Check for frontmatter delimiters
  if (!content.startsWith("---")) {
    return { tags: [], importance: DEFAULT_IMPORTANCE, relatedSources: [] };
  }

  const endIndex = content.indexOf("---", 3);
  if (endIndex === -1) {
    return { tags: [], importance: DEFAULT_IMPORTANCE, relatedSources: [] };
  }

  const frontmatter = content.slice(3, endIndex);
  const importanceMatch =
    frontmatter.match(/^importance:\s*(.+)$/m) ||
    frontmatter.match(/^priority:\s*(.+)$/m);

  const importance = parseImportanceValue(importanceMatch?.[1]);

  return {
    tags: parseFrontmatterList(frontmatter, "tags"),
    importance,
    relatedSources:
      parseFrontmatterList(frontmatter, "links").length > 0
        ? parseFrontmatterList(frontmatter, "links")
        : parseFrontmatterList(frontmatter, "related"),
  };
}

/** Strip frontmatter from content, returning just the body */
function stripFrontmatter(content: string): string {
  if (!content.startsWith("---")) return content;
  const endIndex = content.indexOf("---", 3);
  if (endIndex === -1) return content;
  return content.slice(endIndex + 3).trim();
}

/**
 * Read all supported files from a directory.
 *
 * TODO [Future]: Add OCR/image ingestion and richer code-aware parsing.
 */
async function walkDocuments(
  rootDir: string,
  currentDir: string,
  options: ReadDocumentsOptions,
  documents: Document[]
): Promise<void> {
  const entries = await readdir(currentDir, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = join(currentDir, entry.name);
    const relativePath = relative(rootDir, entryPath);

    if (entry.isDirectory()) {
      if (!options.recursive) continue;
      if ((options.ignoredDirs ?? DEFAULT_IGNORED_DIRS).has(entry.name)) continue;
      if (options.ignoredRelativeDirs?.has(relativePath)) continue;

      await walkDocuments(rootDir, entryPath, options, documents);
      continue;
    }

    const ext = extname(entry.name).toLowerCase();
    if (!options.supportedExtensions.has(ext)) continue;

    const fileStat = await stat(entryPath);
    if (!fileStat.isFile()) continue;
    if (fileStat.size > (options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES)) continue;

    const raw = await extractTextFromFile(entryPath);
    if (!raw) continue;
    const { tags, importance, relatedSources } = extractFrontmatter(raw);
    const content = stripFrontmatter(raw);
    if (!content) continue;

      documents.push({
        filePath: relativePath,
        content,
      modifiedAt: fileStat.mtime.toISOString(),
      tags,
        importance,
        relatedSources,
        sourceType: options.sourceType,
        corpus: options.corpus,
      });
    }
}

export async function readDocuments(
  dirPath: string,
  corpus: CorpusName = "core"
): Promise<Document[]> {
  const documents: Document[] = [];

  await walkDocuments(
    dirPath,
    dirPath,
    {
      corpus,
      sourceType: "note",
      recursive: true,
      supportedExtensions: NOTE_EXTENSIONS,
    },
    documents
  );

  return documents;
}

export async function readWorkspaceDocuments(
  dirPath: string,
  ignoredRelativeDirs: string[] = [],
  corpus: CorpusName = "project"
): Promise<Document[]> {
  const documents: Document[] = [];

  await walkDocuments(
    dirPath,
    dirPath,
    {
      corpus,
      sourceType: "workspace",
      recursive: true,
      supportedExtensions: WORKSPACE_EXTENSIONS,
      ignoredDirs: DEFAULT_IGNORED_DIRS,
      ignoredRelativeDirs: new Set(ignoredRelativeDirs),
    },
    documents
  );

  return documents;
}

/**
 * Chunk a document into smaller pieces for embedding.
 *
 * Strategy: paragraph-based chunking.
 * We split on double newlines, then merge small paragraphs together
 * until we hit a target size. This preserves natural boundaries
 * better than fixed-character splitting.
 *
 * Design decision: Target ~500 chars per chunk. This is a sweet spot
 * for embedding models — large enough to capture meaning, small enough
 * for precise retrieval. The exact number isn't critical; what matters
 * is that chunks feel like coherent units of thought.
 *
 * TODO [Phase 3]: Add overlap between chunks for better recall
 * TODO [Future]: Add semantic chunking (split on topic shifts)
 */
export function chunkDocument(
  doc: Document,
  targetSize: number = 500
): { text: string; index: number }[] {
  function splitOversizedParagraph(paragraph: string): string[] {
    if (paragraph.length <= targetSize) {
      return [paragraph];
    }

    const lines = paragraph.split("\n");
    const parts: string[] = [];
    let currentPart = "";

    for (const line of lines) {
      if (line.length > targetSize) {
        if (currentPart.trim()) {
          parts.push(currentPart.trim());
          currentPart = "";
        }

        for (let i = 0; i < line.length; i += targetSize) {
          parts.push(line.slice(i, i + targetSize).trim());
        }
        continue;
      }

      if (currentPart.length > 0 && currentPart.length + line.length + 1 > targetSize) {
        parts.push(currentPart.trim());
        currentPart = "";
      }

      currentPart += (currentPart ? "\n" : "") + line;
    }

    if (currentPart.trim()) {
      parts.push(currentPart.trim());
    }

    return parts.filter(Boolean);
  }

  // Split on double newlines (paragraph boundaries)
  const paragraphs = doc.content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .flatMap((p) => splitOversizedParagraph(p));

  if (paragraphs.length === 0) return [];

  const chunks: { text: string; index: number }[] = [];
  let current = "";
  let chunkIndex = 0;

  for (const paragraph of paragraphs) {
    // If adding this paragraph would exceed target, save current chunk
    if (current.length > 0 && current.length + paragraph.length > targetSize) {
      chunks.push({ text: current.trim(), index: chunkIndex++ });
      current = "";
    }
    current += (current ? "\n\n" : "") + paragraph;
  }

  // Don't forget the last chunk
  if (current.trim().length > 0) {
    chunks.push({ text: current.trim(), index: chunkIndex });
  }

  return chunks;
}
