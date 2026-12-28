import crypto from "node:crypto";
import {
  AnalysisLanguage,
  LanguageAnalyzer,
  StaticAnalysisResult,
} from "@/lib/analysis/types";
import { detectLanguage } from "@/lib/analysis/languageDetection";
import {
  computeAnalysisSummary,
  normalizeFindings,
} from "@/lib/analysis/scoring";
import { javascriptAnalyzer } from "@/lib/analysis/analyzers/javascript";
import { typescriptAnalyzer } from "@/lib/analysis/analyzers/typescript";
import { pythonAnalyzer } from "@/lib/analysis/analyzers/python";
import { htmlAnalyzer } from "@/lib/analysis/analyzers/html";
import { cssAnalyzer } from "@/lib/analysis/analyzers/css";
import { javaAnalyzer } from "@/lib/analysis/analyzers/java";
import { cAnalyzer, cppAnalyzer } from "@/lib/analysis/analyzers/cpp";

const ANALYZER_REGISTRY = new Map<AnalysisLanguage, LanguageAnalyzer>([
  ["javascript", javascriptAnalyzer],
  ["typescript", typescriptAnalyzer],
  ["python", pythonAnalyzer],
  ["html", htmlAnalyzer],
  ["css", cssAnalyzer],
  ["java", javaAnalyzer],
  ["c", cAnalyzer],
  ["cpp", cppAnalyzer],
]);

export function registerAnalyzer(analyzer: LanguageAnalyzer): void {
  ANALYZER_REGISTRY.set(analyzer.language, analyzer);
}

export function getAnalyzer(
  language: AnalysisLanguage
): LanguageAnalyzer | undefined {
  return ANALYZER_REGISTRY.get(language);
}

export function listRegisteredLanguages(): AnalysisLanguage[] {
  return Array.from(ANALYZER_REGISTRY.keys());
}

/**
 * Decoupled static analysis pipeline entry point.
 * Inspects source code purely statically — never executes submitted programs.
 */
export async function analyzeCodeSubmission(params: {
  code: string;
  fileName: string;
  declaredLanguage?: AnalysisLanguage | null;
  fileSizeBytes: number;
  lineCount: number;
}): Promise<StaticAnalysisResult> {
  const startedAt = performance.now();

  const detection = detectLanguage({
    fileName: params.fileName,
    declaredLanguage: params.declaredLanguage,
    code: params.code,
  });

  const contentSha256 = crypto
    .createHash("sha256")
    .update(params.code, "utf8")
    .digest("hex");

  const analyzer = getAnalyzer(detection.language);

  if (!analyzer) {
    const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
    const { summary, status } = computeAnalysisSummary({
      findings: [],
      language: detection.language,
      engineStatus: "unavailable",
    });

    return {
      language: detection.language,
      languageSource: detection.source,
      languageMismatchWarning: detection.mismatchWarning,
      fileName: params.fileName,
      lineCount: params.lineCount,
      fileSizeBytes: params.fileSizeBytes,
      contentSha256,
      analysisStatus: status,
      metadata: {
        engineName: "Unavailable",
        engineVersion: "0.0.0",
        engineStatus: "unavailable",
        limitationNotice: `No static analysis engine is registered for ${detection.language}.`,
      },
      summary,
      findings: [],
      durationMs,
    };
  }

  const rawOutput = await analyzer.analyze({
    code: params.code,
    fileName: params.fileName,
    language: detection.language,
  });

  const findings = normalizeFindings(rawOutput.findings, params.fileName);
  const { summary, status } = computeAnalysisSummary({
    findings,
    language: detection.language,
    engineStatus: rawOutput.metadata.engineStatus,
  });

  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));

  return {
    language: detection.language,
    languageSource: detection.source,
    languageMismatchWarning: detection.mismatchWarning,
    fileName: params.fileName,
    lineCount: params.lineCount,
    fileSizeBytes: params.fileSizeBytes,
    contentSha256,
    analysisStatus: status,
    metadata: rawOutput.metadata,
    summary,
    findings,
    durationMs,
  };
}
