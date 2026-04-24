import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { parse as parseCsv } from "csv-parse/sync";
import { convert as htmlToText } from "html-to-text";
import JSZip from "jszip";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

export const NOTE_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".pdf",
  ".docx",
  ".html",
  ".htm",
  ".epub",
  ".csv",
  ".tsv",
  ".json",
  ".py",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
]);

export const WORKSPACE_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".pdf",
  ".docx",
  ".html",
  ".htm",
  ".epub",
  ".csv",
  ".tsv",
  ".json",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
]);

function normalizeText(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\u0000/g, "").trim();
}

function formatDelimitedText(raw: string, delimiter: "," | "\t"): string {
  const records = parseCsv(raw, {
    delimiter,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  }) as string[][];

  if (records.length === 0) {
    return normalizeText(raw);
  }

  if (records.length === 1) {
    return records[0].join(" | ");
  }

  const header = records[0];
  const rows = records.slice(1).map((row) =>
    header
      .map((column, index) => `${column || `column_${index + 1}`}: ${row[index] ?? ""}`)
      .join(" | ")
  );

  return normalizeText([
    `Columns: ${header.join(", ")}`,
    ...rows,
  ].join("\n"));
}

async function extractPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    return normalizeText(result.text);
  } finally {
    await parser.destroy();
  }
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return normalizeText(result.value);
}

function extractHtml(raw: string): string {
  return normalizeText(
    htmlToText(raw, {
      wordwrap: false,
      selectors: [
        { selector: "a", options: { ignoreHref: true } },
        { selector: "img", format: "skip" },
      ],
    })
  );
}

async function extractEpub(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files)
    .filter(
      (entry) =>
        !entry.dir && /\.(xhtml|html|htm)$/i.test(entry.name)
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const chapters: string[] = [];
  for (const entry of entries) {
    const html = await entry.async("text");
    const text = extractHtml(html);
    if (text) {
      chapters.push(text);
    }
  }

  return normalizeText(chapters.join("\n\n"));
}

function extractJson(raw: string): string {
  try {
    return normalizeText(JSON.stringify(JSON.parse(raw), null, 2));
  } catch {
    return normalizeText(raw);
  }
}

export async function extractTextFromFile(filePath: string): Promise<string> {
  const extension = extname(filePath).toLowerCase();

  switch (extension) {
    case ".pdf": {
      return extractPdf(await readFile(filePath));
    }
    case ".docx": {
      return extractDocx(await readFile(filePath));
    }
    case ".html":
    case ".htm": {
      return extractHtml(await readFile(filePath, "utf-8"));
    }
    case ".epub": {
      return extractEpub(await readFile(filePath));
    }
    case ".csv": {
      return formatDelimitedText(await readFile(filePath, "utf-8"), ",");
    }
    case ".tsv": {
      return formatDelimitedText(await readFile(filePath, "utf-8"), "\t");
    }
    case ".json": {
      return extractJson(await readFile(filePath, "utf-8"));
    }
    default: {
      return normalizeText(await readFile(filePath, "utf-8"));
    }
  }
}
