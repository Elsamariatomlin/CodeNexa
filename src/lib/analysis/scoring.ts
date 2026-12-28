import {
  AnalysisLanguage,
  AnalysisStatus,
  LANGUAGE_DESCRIPTORS,
  NormalizedSeverity,
  RawAnalyzerOutput,
  StaticAnalysisFinding,
  StaticAnalysisSummary,
} from "@/lib/analysis/types";

const MAX_NORMALIZED_FINDINGS = 200;

const SEVERITY_RANK: Record<NormalizedSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

export function normalizeFindings(
  raw: RawAnalyzerOutput["findings"],
  fileName: string
): StaticAnalysisFinding[] {
  const seen = new Set<string>();
  const normalized: StaticAnalysisFinding[] = [];

  for (const item of raw) {
    const line = Math.max(1, Math.floor(item.line || 1));
    const column = Math.max(1, Math.floor(item.column || 1));
    const ruleId = (item.ruleId || "CNX-GEN-000").trim();
    const message = (item.message || "Static analysis issue detected.").trim();
    const explanation = (item.explanation || message).trim();

    const dedupeKey = `${ruleId}:${line}:${column}:${message}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    normalized.push({
      id: `${ruleId}-${line}-${column}-${normalized.length + 1}`,
      severity: item.severity,
      category: item.category,
      ruleId,
      message,
      explanation,
      suggestedFix: item.suggestedFix?.trim() || undefined,
      fileName,
      line,
      column,
      endLine:
        typeof item.endLine === "number" && item.endLine >= line
          ? Math.floor(item.endLine)
          : undefined,
      endColumn:
        typeof item.endColumn === "number" && item.endColumn >= 1
          ? Math.floor(item.endColumn)
          : undefined,
    });
  }

  normalized.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    if (a.line !== b.line) return a.line - b.line;
    if (a.column !== b.column) return a.column - b.column;
    return a.ruleId.localeCompare(b.ruleId);
  });

  return normalized.slice(0, MAX_NORMALIZED_FINDINGS);
}

export function computeAnalysisSummary(params: {
  findings: StaticAnalysisFinding[];
  language: AnalysisLanguage;
  engineStatus: RawAnalyzerOutput["metadata"]["engineStatus"];
}): { summary: StaticAnalysisSummary; status: AnalysisStatus } {
  const { findings, language, engineStatus } = params;
  const langLabel = LANGUAGE_DESCRIPTORS[language].label;

  if (engineStatus === "unavailable") {
    return {
      status: "unsupported",
      summary: {
        totalIssues: 0,
        errorCount: 0,
        warningCount: 0,
        infoCount: 0,
        qualityScore: 0,
        summaryText: `Static analysis engine for ${langLabel} is unavailable in this environment.`,
      },
    };
  }

  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  let hasSyntaxOrSecurityError = false;

  for (const f of findings) {
    if (f.severity === "error") {
      errorCount++;
      if (f.category === "syntax" || f.category === "security") {
        hasSyntaxOrSecurityError = true;
      }
    } else if (f.severity === "warning") {
      warningCount++;
    } else {
      infoCount++;
    }
  }

  const totalIssues = findings.length;
  let score = 100 - errorCount * 14 - warningCount * 5 - Math.round(infoCount * 1.5);
  if (hasSyntaxOrSecurityError && score > 65) {
    score = 65;
  }
  const qualityScore = Math.max(0, Math.min(100, score));

  let summaryText: string;
  if (totalIssues === 0) {
    summaryText =
      engineStatus === "basic"
        ? `No issues flagged by the basic ${langLabel} lexical/security scanner. Full compiler-level diagnostics require an external toolchain.`
        : `Clean static analysis pass for ${langLabel} with zero errors or warnings detected.`;
  } else if (errorCount > 0) {
    summaryText = `Detected ${errorCount} error${errorCount === 1 ? "" : "s"}, ${warningCount} warning${warningCount === 1 ? "" : "s"}, and ${infoCount} informational note${infoCount === 1 ? "" : "s"} in ${langLabel}. Resolve errors first before merging.`;
  } else if (warningCount > 0) {
    summaryText = `No blocking errors found in ${langLabel}, with ${warningCount} warning${warningCount === 1 ? "" : "s"} and ${infoCount} informational suggestion${infoCount === 1 ? "" : "s"} to review.`;
  } else {
    summaryText = `No errors or warnings found in ${langLabel}. ${infoCount} informational suggestion${infoCount === 1 ? "" : "s"} available for polish.`;
  }

  const status: AnalysisStatus = engineStatus === "basic" ? "partial" : "completed";

  return {
    status,
    summary: {
      totalIssues,
      errorCount,
      warningCount,
      infoCount,
      qualityScore,
      summaryText,
    },
  };
}
