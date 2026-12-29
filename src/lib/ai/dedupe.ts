import { AIFinding } from "@/lib/ai/types";
import { StaticAnalysisFinding } from "@/lib/analysis/types";

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "code",
  "line",
  "use",
  "using",
  "avoid",
  "may",
  "can",
  "will",
  "not",
  "are",
  "was",
  "has",
  "have",
  "should",
  "instead",
  "potential",
  "possible",
  "issue",
  "detected",
  "found",
]);

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const SEVERITY_RANK = { error: 0, warning: 1, info: 2 } as const;
const CONFIDENCE_RANK = { high: 0, medium: 1, low: 2 } as const;

export interface DeduplicationResult {
  findings: AIFinding[];
  deduplicatedCount: number;
}

/**
 * Suppresses duplicate AI findings that repeat either an existing deterministic
 * static analysis finding or another AI finding on the same/adjacent line.
 * Distinct issues on the same line (e.g., a race condition alongside a style
 * warning) are preserved.
 */
export function deduplicateAIFindings(
  aiFindings: AIFinding[],
  staticFindings: StaticAnalysisFinding[]
): DeduplicationResult {
  const kept: AIFinding[] = [];
  const keptTokens: { finding: AIFinding; tokens: Set<string> }[] = [];
  let deduplicatedCount = 0;

  const staticIndexed = staticFindings.map((s) => ({
    finding: s,
    tokens: tokenize(`${s.ruleId} ${s.category} ${s.message} ${s.explanation}`),
  }));

  for (const ai of aiFindings) {
    const aiTokens = tokenize(`${ai.category} ${ai.title} ${ai.explanation}`);
    const aiTitleTokens = tokenize(`${ai.title}`);

    // 1. Check against deterministic static findings (within ±1 line)
    const duplicatesStatic = staticIndexed.some(({ finding: st, tokens }) => {
      const lineDiff = Math.abs(ai.line - st.line);
      if (lineDiff > 1) return false;
      if (ai.category !== st.category && lineDiff > 0) return false;

      const fullSim = jaccardSimilarity(aiTokens, tokens);
      const titleSim = jaccardSimilarity(aiTitleTokens, tokens);
      const sameCategoryClose =
        ai.category === st.category &&
        lineDiff === 0 &&
        (fullSim >= 0.25 || titleSim >= 0.34);

      return sameCategoryClose || fullSim >= 0.45 || titleSim >= 0.55;
    });

    if (duplicatesStatic) {
      deduplicatedCount++;
      continue;
    }

    // 2. Check against already-kept AI findings (within ±1 line)
    const duplicatesAi = keptTokens.some(({ finding: prev, tokens }) => {
      const lineDiff = Math.abs(ai.line - prev.line);
      if (lineDiff > 1) return false;
      const fullSim = jaccardSimilarity(aiTokens, tokens);
      const titleSim = jaccardSimilarity(aiTitleTokens, tokenize(prev.title));
      return (
        (ai.category === prev.category && titleSim >= 0.5) || fullSim >= 0.6
      );
    });

    if (duplicatesAi) {
      deduplicatedCount++;
      continue;
    }

    kept.push(ai);
    keptTokens.push({ finding: ai, tokens: aiTokens });
  }

  // Deterministic ordering: severity -> confidence -> line -> title
  kept.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    const confDiff =
      CONFIDENCE_RANK[a.confidence] - CONFIDENCE_RANK[b.confidence];
    if (confDiff !== 0) return confDiff;
    if (a.line !== b.line) return a.line - b.line;
    return a.title.localeCompare(b.title);
  });

  // Re-assign clean sequential IDs matching the final array
  const finalized = kept.map((item, idx) => ({
    ...item,
    id: `ai-${item.line}-${idx + 1}`,
  }));

  return { findings: finalized, deduplicatedCount };
}
