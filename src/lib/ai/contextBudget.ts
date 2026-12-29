import { ContextBudgetResult } from "@/lib/ai/types";
import { StaticAnalysisFinding } from "@/lib/analysis/types";
import {
  DEFAULT_AI_MAX_INPUT_CHARS,
  DEFAULT_AI_MAX_INPUT_LINES,
} from "@/lib/ai/config";

interface LineRange {
  start: number; // 1-based inclusive
  end: number; // 1-based inclusive
}

function mergeRanges(ranges: LineRange[]): LineRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: LineRange[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const prev = merged[merged.length - 1];
    if (current.start <= prev.end + 2) {
      prev.end = Math.max(prev.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/**
 * Formats source code with explicit 1-based line numbers (`  1 | ...`) and
 * deterministically windows large files so prompts stay within configured
 * character and line budgets without losing context around static findings.
 */
export function buildLineNumberedContext(params: {
  code: string;
  staticFindings?: StaticAnalysisFinding[];
  maxChars?: number;
  maxLines?: number;
}): ContextBudgetResult {
  const maxChars = params.maxChars ?? DEFAULT_AI_MAX_INPUT_CHARS;
  const maxLines = params.maxLines ?? DEFAULT_AI_MAX_INPUT_LINES;
  const normalized = params.code.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const totalLineCount = Math.max(1, lines.length);
  const padWidth = String(totalLineCount).length;

  const formatLine = (lineNo: number) =>
    `${String(lineNo).padStart(padWidth, " ")} | ${lines[lineNo - 1] ?? ""}`;

  // Fast path: small file fits completely within both line and char budgets
  if (totalLineCount <= maxLines) {
    const allFormatted = lines.map((_, idx) => formatLine(idx + 1)).join("\n");
    if (allFormatted.length <= maxChars) {
      return {
        formattedCode: allFormatted,
        truncated: false,
        analyzedLineRange: { start: 1, end: totalLineCount },
        includedLineCount: totalLineCount,
        totalLineCount,
      };
    }
  }

  // Smart windowing: top header + ±20 lines around static findings + bottom tail
  const headEnd = Math.min(totalLineCount, Math.max(40, Math.floor(maxLines * 0.45)));
  const tailSize = Math.min(totalLineCount, Math.max(20, Math.floor(maxLines * 0.15)));
  const tailStart = Math.max(1, totalLineCount - tailSize + 1);

  const candidateRanges: LineRange[] = [
    { start: 1, end: headEnd },
    { start: tailStart, end: totalLineCount },
  ];

  for (const f of params.staticFindings ?? []) {
    const center = Math.max(1, Math.min(totalLineCount, Math.floor(f.line || 1)));
    candidateRanges.push({
      start: Math.max(1, center - 20),
      end: Math.min(totalLineCount, center + 20),
    });
  }

  const merged = mergeRanges(candidateRanges);
  const outputLines: string[] = [];
  let charCount = 0;
  let includedLineCount = 0;
  let firstLine = totalLineCount;
  let lastLine = 1;
  let prevEnd = 0;

  for (const range of merged) {
    if (prevEnd > 0 && range.start > prevEnd + 1) {
      const omitted = range.start - prevEnd - 1;
      const marker = `// ... [${omitted} line${omitted === 1 ? "" : "s"} omitted for AI context budget] ...`;
      if (charCount + marker.length + 1 > maxChars) break;
      outputLines.push(marker);
      charCount += marker.length + 1;
    }

    let budgetHit = false;
    for (let ln = range.start; ln <= range.end; ln++) {
      if (includedLineCount >= maxLines) {
        budgetHit = true;
        break;
      }
      const lineStr = formatLine(ln);
      if (charCount + lineStr.length + 1 > maxChars) {
        budgetHit = true;
        break;
      }
      outputLines.push(lineStr);
      charCount += lineStr.length + 1;
      includedLineCount++;
      if (ln < firstLine) firstLine = ln;
      if (ln > lastLine) lastLine = ln;
      prevEnd = ln;
    }

    if (budgetHit) break;
  }

  // Fallback when even line 1 alone exceeds maxChars
  if (includedLineCount === 0) {
    const sliced = formatLine(1).slice(0, maxChars);
    return {
      formattedCode: sliced,
      truncated: true,
      analyzedLineRange: { start: 1, end: 1 },
      includedLineCount: 1,
      totalLineCount,
    };
  }

  if (lastLine < totalLineCount) {
    const remaining = totalLineCount - lastLine;
    outputLines.push(
      `// ... [${remaining} trailing line${remaining === 1 ? "" : "s"} omitted for AI context budget] ...`
    );
  }

  return {
    formattedCode: outputLines.join("\n"),
    truncated: true,
    analyzedLineRange: { start: firstLine, end: lastLine },
    includedLineCount,
    totalLineCount,
  };
}
