export type QueryIntent =
  | "definition"
  | "procedure"
  | "location"
  | "reason"
  | "general";

export interface QueryAnalysis {
  normalized: string;
  intent: QueryIntent;
  contentTerms: string[];
  target: string | null;
}

const QUERY_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "can",
  "command",
  "commands",
  "do",
  "does",
  "for",
  "how",
  "i",
  "in",
  "is",
  "it",
  "mean",
  "means",
  "of",
  "the",
  "to",
  "what",
  "where",
  "why",
]);

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9._/-]+/g) ?? [];
}

function detectDefinitionTarget(normalized: string): string | null {
  const cleaned = normalized.replace(/[`"']/g, "").trim();
  const patterns = [
    /^what does(?: the)?\s+([a-z0-9._/-]+)(?:\s+command)?\s+mean\??$/,
    /^what does(?: the)?\s+([a-z0-9._/-]+)(?:\s+command)?\s+do\??$/,
    /^what is(?: the)?\s+([a-z0-9._/-]+)(?:\s+command)?\??$/,
    /^define(?: the)?\s+([a-z0-9._/-]+)(?:\s+command)?\??$/,
    /^([a-z0-9._/-]+)(?:\s+command)?\s+meaning\??$/,
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  const tokens = tokenize(cleaned).filter((term) => !QUERY_STOP_WORDS.has(term));
  if (tokens.length === 1) {
    return tokens[0];
  }

  return null;
}

export function analyzeQuery(query: string): QueryAnalysis {
  const normalized = query.trim().toLowerCase();
  const target = detectDefinitionTarget(normalized);
  const contentTerms = tokenize(normalized).filter(
    (term) => !QUERY_STOP_WORDS.has(term)
  );

  if (target) {
    return {
      normalized,
      intent: "definition",
      contentTerms: contentTerms.length > 0 ? contentTerms : [target],
      target,
    };
  }

  if (/^how\b/.test(normalized)) {
    return { normalized, intent: "procedure", contentTerms, target: null };
  }

  if (/^where\b/.test(normalized)) {
    return { normalized, intent: "location", contentTerms, target: null };
  }

  if (/^why\b/.test(normalized)) {
    return { normalized, intent: "reason", contentTerms, target: null };
  }

  return {
    normalized,
    intent: "general",
    contentTerms: contentTerms.length > 0 ? contentTerms : tokenize(normalized),
    target: null,
  };
}
