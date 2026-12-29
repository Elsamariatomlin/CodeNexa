"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Info,
  Loader2,
  ShieldAlert,
  Terminal,
  Wrench,
} from "lucide-react";
import {
  NormalizedSeverity,
  StaticAnalysisFinding,
  StaticAnalysisResult,
} from "@/lib/analysis/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface StaticAnalysisResultsPanelProps {
  result: StaticAnalysisResult | null;
  isAnalyzing: boolean;
  isLoadingSaved?: boolean;
  persisted: boolean;
  persistenceNotice?: string | null;
  onSelectFinding: (finding: StaticAnalysisFinding) => void;
}

type SeverityFilter = "all" | NormalizedSeverity;

export function StaticAnalysisResultsPanel({
  result,
  isAnalyzing,
  isLoadingSaved = false,
  persisted,
  persistenceNotice,
  onSelectFinding,
}: StaticAnalysisResultsPanelProps) {
  const [filter, setFilter] = useState<SeverityFilter>("all");

  const filteredFindings = useMemo(() => {
    if (!result) return [];
    if (filter === "all") return result.findings;
    return result.findings.filter((f) => f.severity === filter);
  }, [result, filter]);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Static Analysis Results</CardTitle>
          <CardDescription>
            {result
              ? `${result.metadata.engineName} · ${result.durationMs}ms`
              : "Real-time syntax, quality & security diagnostics"}
          </CardDescription>
        </div>

        {result && (
          <Badge
            variant={
              result.metadata.engineStatus === "full"
                ? "primary"
                : result.metadata.engineStatus === "basic"
                ? "warning"
                : "danger"
            }
          >
            {result.metadata.engineStatus === "full"
              ? "Full Engine"
              : result.metadata.engineStatus === "basic"
              ? "Basic Scanner"
              : "Unavailable"}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex-1 space-y-4">
        {isAnalyzing || isLoadingSaved ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
            <p className="mt-3 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              {isLoadingSaved
                ? "Loading saved review..."
                : "Running static analysis..."}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#5E645F] dark:text-[#A0A5A1]">
              {isLoadingSaved
                ? "Retrieving saved source code and normalized diagnostics from Supabase."
                : "Validating input, inspecting AST/syntax rules, and normalizing diagnostics without executing submitted code."}
            </p>
          </div>
        ) : !result ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#6E7470] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#C6F52A]">
              <Terminal className="h-5 w-5" />
            </div>
            <p className="mt-3.5 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              Ready for static inspection
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
              Write or upload source code in JS, TS, Python, Java, C, C++, HTML,
              or CSS, then click <strong>Analyze Code</strong>.
            </p>
          </div>
        ) : (
          <>
            {/* Engine Limitation Notice (honest disclosure for Java / C / C++ / non-Ruff Python) */}
            {result.metadata.limitationNotice && (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{result.metadata.limitationNotice}</span>
                </div>
              </div>
            )}

            {/* Language mismatch warning */}
            {result.languageMismatchWarning && (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{result.languageMismatchWarning}</span>
                </div>
              </div>
            )}

            {/* Persistence status notice */}
            {persistenceNotice ? (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
                <div className="flex items-start gap-2">
                  <Database className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{persistenceNotice}</span>
                </div>
              </div>
            ) : persisted ? (
              <div className="flex items-center justify-between rounded-md border border-[#C6F52A]/35 bg-[#EBF7B8]/50 px-3 py-2 text-xs text-[#263600] dark:border-[#C6F52A]/30 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Database className="h-3.5 w-3.5" />
                  Saved to your Supabase account
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] opacity-85">
                  <Clock className="h-3 w-3" />
                  {result.durationMs}ms
                </span>
              </div>
            ) : null}

            {/* Score & Counts Summary Grid */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2">
              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                  Quality Score
                </p>
                <p
                  className={`mt-1 font-mono text-xl font-semibold ${
                    result.summary.qualityScore >= 80
                      ? "text-[#4D6B00] dark:text-[#C6F52A]"
                      : result.summary.qualityScore >= 55
                      ? "text-amber-600 dark:text-[#FACC15]"
                      : "text-rose-600 dark:text-[#FF7A7A]"
                  }`}
                >
                  {result.summary.qualityScore} / 100
                </p>
              </div>

              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                  Total Issues
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#111512] dark:text-[#F5F5F5]">
                  {result.summary.totalIssues}
                </p>
              </div>

              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-2.5 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                  Errors / Warnings
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  <span className="text-rose-600 dark:text-[#FF7A7A]">
                    {result.summary.errorCount}E
                  </span>{" "}
                  <span className="text-[#6E7470]">·</span>{" "}
                  <span className="text-amber-600 dark:text-[#FACC15]">
                    {result.summary.warningCount}W
                  </span>
                </p>
              </div>

              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-2.5 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                  Informational
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#111512] dark:text-[#D6DBD7]">
                  {result.summary.infoCount} notes
                </p>
              </div>
            </div>

            {/* Executive Summary */}
            <p className="rounded-md border border-[#E6E9E6] bg-[#F6F7F6] px-3 py-2.5 text-xs leading-relaxed text-[#454B47] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#A0A5A1]">
              {result.summary.summaryText}
            </p>

            {/* Severity Filter Tabs */}
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filter diagnostics by severity"
            >
              {(
                [
                  { id: "all", label: `All (${result.summary.totalIssues})` },
                  { id: "error", label: `Errors (${result.summary.errorCount})` },
                  {
                    id: "warning",
                    label: `Warnings (${result.summary.warningCount})`,
                  },
                  { id: "info", label: `Info (${result.summary.infoCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`rounded px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                    filter === tab.id
                      ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                      : "border border-[#DCDFD9] bg-white text-[#5E645F] hover:text-[#111512] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Findings List */}
            {filteredFindings.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-md border border-[#E6E9E6] bg-[#F6F7F6] px-4 py-8 text-center dark:border-[#292D2A] dark:bg-[#080A09]">
                <CheckCircle2 className="h-6 w-6 text-[#4D6B00] dark:text-[#C6F52A]" />
                <p className="mt-2 text-xs font-medium text-[#111512] dark:text-[#F5F5F5]">
                  {result.findings.length === 0
                    ? "Zero issues detected"
                    : "No findings match this severity filter"}
                </p>
              </div>
            ) : (
              <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                {filteredFindings.map((finding) => {
                  const isErr = finding.severity === "error";
                  const isWarn = finding.severity === "warning";
                  return (
                    <div
                      key={finding.id}
                      onClick={() => onSelectFinding(finding)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectFinding(finding);
                        }
                      }}
                      className={`rounded-md border p-3 text-xs transition-colors cursor-pointer ${
                        isErr
                          ? "border-rose-200 bg-rose-50/50 hover:border-rose-300 dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/[0.07] dark:hover:border-[#FF5C5C]/55"
                          : isWarn
                          ? "border-amber-200 bg-amber-50/50 hover:border-amber-300 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/[0.07] dark:hover:border-[#EAB308]/55"
                          : "border-[#DCDFD9] bg-[#F6F7F6] hover:border-[#A0A5A1] dark:border-[#292D2A] dark:bg-[#080A09] dark:hover:border-[#3A403C]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          {isErr ? (
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-[#FF7A7A]" />
                          ) : isWarn ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-[#FACC15]" />
                          ) : (
                            <Info className="h-3.5 w-3.5 shrink-0 text-[#6E7470] dark:text-[#A0A5A1]" />
                          )}
                          <Badge
                            variant={
                              isErr ? "error" : isWarn ? "warning" : "info"
                            }
                          >
                            {finding.severity}
                          </Badge>
                          <span className="font-mono text-[10px] text-[#6E7470] dark:text-[#A0A5A1]">
                            {finding.ruleId}
                          </span>
                        </div>

                        <span
                          className="font-mono text-[10px] font-medium text-[#4D6B00] dark:text-[#C6F52A]"
                          title="Jump to line in editor"
                        >
                          {finding.fileName}:{finding.line}:{finding.column}
                        </span>
                      </div>

                      <p className="mt-1.5 font-semibold text-[#111512] dark:text-[#F5F5F5]">
                        {finding.message}
                      </p>

                      {finding.explanation !== finding.message && (
                        <p className="mt-1 leading-relaxed text-[#525853] dark:text-[#A0A5A1]">
                          {finding.explanation}
                        </p>
                      )}

                      {finding.suggestedFix && (
                        <div className="mt-2 flex items-start gap-1.5 rounded border border-[#C6F52A]/30 bg-[#EBF7B8]/40 px-2.5 py-1.5 text-[11px] text-[#263600] dark:border-[#C6F52A]/25 dark:bg-[#C6F52A]/[0.07] dark:text-[#C6F52A]">
                          <Wrench className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{finding.suggestedFix}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
