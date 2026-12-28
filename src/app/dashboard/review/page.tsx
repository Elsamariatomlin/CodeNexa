"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FileCode2,
  Play,
  Upload,
  ClipboardPaste,
  AlertCircle,
  Loader2,
  History,
  Trash2,
} from "lucide-react";
import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
  PersistedSubmissionSummary,
  StaticAnalysisFinding,
  StaticAnalysisResult,
} from "@/lib/analysis/types";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import {
  CodeEditorPanel,
  EditorJumpTarget,
} from "@/components/editor/CodeEditorPanel";
import { FileUploadZone } from "@/components/editor/FileUploadZone";
import { StaticAnalysisResultsPanel } from "@/components/editor/StaticAnalysisResultsPanel";

type InputMode = "paste" | "upload";

const DRAFT_STORAGE_KEY = "codenexa-phase3-review-draft";

interface AnalyzeApiResponse {
  submissionId: string | null;
  reviewId: string | null;
  persisted: boolean;
  persistenceNotice?: string;
  analyzedAt: string;
  analysis: StaticAnalysisResult;
  error?: string;
  message?: string;
}

export default function NewCodeReviewPage() {
  const [inputMode, setInputMode] = useState<InputMode>("paste");
  const [language, setLanguage] = useState<AnalysisLanguage>("javascript");
  const [fileName, setFileName] = useState(
    LANGUAGE_DESCRIPTORS.javascript.sampleFileName
  );
  const [code, setCode] = useState(LANGUAGE_DESCRIPTORS.javascript.sampleCode);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] =
    useState<StaticAnalysisResult | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [persistenceNotice, setPersistenceNotice] = useState<string | null>(
    null
  );
  const [jumpToTarget, setJumpToTarget] = useState<EditorJumpTarget | null>(
    null
  );

  const [recentSubmissions, setRecentSubmissions] = useState<
    PersistedSubmissionSummary[]
  >([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);

  // Restore draft across dashboard navigation
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          language?: AnalysisLanguage;
          fileName?: string;
          code?: string;
        };
        if (
          parsed.language &&
          (ANALYSIS_LANGUAGES as readonly string[]).includes(parsed.language)
        ) {
          setLanguage(parsed.language);
        }
        if (typeof parsed.fileName === "string" && parsed.fileName.trim()) {
          setFileName(parsed.fileName);
        }
        if (typeof parsed.code === "string") {
          setCode(parsed.code);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  // Persist editor draft automatically while navigating
  useEffect(() => {
    if (!draftLoaded) return;
    try {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ language, fileName, code })
      );
    } catch {
      // Ignore quota errors
    }
  }, [draftLoaded, language, fileName, code]);

  const fetchRecentSubmissions = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const res = await fetch("/api/submissions?limit=8", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const payload = (await res.json()) as {
        submissions?: PersistedSubmissionSummary[];
        migrationPending?: boolean;
      };
      setRecentSubmissions(payload.submissions ?? []);
      setMigrationPending(Boolean(payload.migrationPending));
    } catch {
      // Keep page usable if network request fails
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    fetchRecentSubmissions();
  }, [fetchRecentSubmissions]);

  const handleLanguageChange = (nextLang: AnalysisLanguage) => {
    const prevDescriptor = LANGUAGE_DESCRIPTORS[language];
    const nextDescriptor = LANGUAGE_DESCRIPTORS[nextLang];

    setLanguage(nextLang);
    setValidationError(null);
    setAnalysisResult(null);
    setPersistenceNotice(null);
    setPersisted(false);
    setUploadedFile(null);

    if (!code.trim() || code === prevDescriptor.sampleCode) {
      setCode(nextDescriptor.sampleCode);
      setFileName(nextDescriptor.sampleFileName);
    } else {
      const base = fileName.replace(/\.[a-z0-9]+$/i, "") || "snippet";
      setFileName(`${base}${nextDescriptor.defaultExtension}`);
    }
  };

  const handleFileLoaded = (payload: {
    file: File;
    fileName: string;
    content: string;
    language: AnalysisLanguage;
    sizeBytes: number;
  }) => {
    setUploadedFile(payload.file);
    setFileName(payload.fileName);
    setLanguage(payload.language);
    setCode(payload.content);
    setValidationError(null);
    setAnalysisResult(null);
    setPersisted(false);
    setPersistenceNotice(null);
  };

  const handleAnalyze = async () => {
    if (!code.trim()) {
      setValidationError(
        "Please paste source code or upload a supported file before running static analysis."
      );
      return;
    }

    setValidationError(null);
    setIsAnalyzing(true);
    setPersistenceNotice(null);

    try {
      let response: Response;

      // Use real multipart upload when an untouched uploaded File is active in upload mode
      if (inputMode === "upload" && uploadedFile) {
        const formData = new FormData();
        formData.append("file", uploadedFile);
        formData.append("language", language);
        response = await fetch("/api/submissions/analyze", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch("/api/submissions/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            fileName:
              fileName.trim() || LANGUAGE_DESCRIPTORS[language].sampleFileName,
            language,
            submissionMethod: inputMode,
          }),
        });
      }

      const payload = (await response.json()) as AnalyzeApiResponse;

      if (!response.ok) {
        setValidationError(
          payload.message ||
            "Static analysis request could not be completed. Please verify your input."
        );
        return;
      }

      setAnalysisResult(payload.analysis);
      setPersisted(Boolean(payload.persisted));
      setPersistenceNotice(payload.persistenceNotice ?? null);

      if (payload.persisted) {
        fetchRecentSubmissions();
      }
    } catch {
      setValidationError(
        "Network error while contacting the static analysis service. Please try again."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadSavedSubmission = async (id: string) => {
    setValidationError(null);
    try {
      const res = await fetch(`/api/submissions/${id}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        submission?: {
          fileName: string;
          sourceCode: string;
          detectedLanguage: AnalysisLanguage;
          languageSource: StaticAnalysisResult["languageSource"];
          lineCount: number;
          fileSizeBytes: number;
          analysisStatus: StaticAnalysisResult["analysisStatus"];
          analyzerEngine: string;
          engineStatus: StaticAnalysisResult["metadata"]["engineStatus"];
          qualityScore: number | null;
          errorCount: number;
          warningCount: number;
          infoCount: number;
          analysisDurationMs: number | null;
          summary: string | null;
          findings: StaticAnalysisFinding[];
        };
      };
      const sub = data.submission;
      if (!sub) return;

      setLanguage(sub.detectedLanguage);
      setFileName(sub.fileName);
      setCode(sub.sourceCode);
      setUploadedFile(null);
      setPersisted(true);
      setPersistenceNotice(null);
      setAnalysisResult({
        language: sub.detectedLanguage,
        languageSource: sub.languageSource,
        fileName: sub.fileName,
        lineCount: sub.lineCount,
        fileSizeBytes: sub.fileSizeBytes,
        contentSha256: "",
        analysisStatus: sub.analysisStatus,
        metadata: {
          engineName: sub.analyzerEngine,
          engineVersion: "saved",
          engineStatus: sub.engineStatus,
        },
        summary: {
          totalIssues: sub.findings.length,
          errorCount: sub.errorCount,
          warningCount: sub.warningCount,
          infoCount: sub.infoCount,
          qualityScore: sub.qualityScore ?? 0,
          summaryText: sub.summary ?? "",
        },
        findings: sub.findings,
        durationMs: sub.analysisDurationMs ?? 0,
      });
    } catch {
      setValidationError("Unable to load saved submission.");
    }
  };

  const handleDeleteSubmission = async (
    e: React.MouseEvent,
    id: string
  ) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/submissions/${id}`, { method: "DELETE" });
      if (res.ok) {
        setRecentSubmissions((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleSelectFinding = (finding: StaticAnalysisFinding) => {
    setJumpToTarget({
      line: finding.line,
      column: finding.column,
      nonce: Date.now(),
    });
  };

  const descriptor = LANGUAGE_DESCRIPTORS[language];

  return (
    <div className="space-y-6">
      {/* Page Header & Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#DCDFD9] bg-white p-5 sm:flex-row sm:items-center dark:border-[#292D2A] dark:bg-[#0D100E]">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
            Code Submission &amp; Static Analysis
          </h2>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Paste source code or upload a file to detect syntax errors, quality
            issues, and security vulnerabilities statically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-48">
            <Select
              aria-label="Select programming language"
              value={language}
              onChange={(e) =>
                handleLanguageChange(e.target.value as AnalysisLanguage)
              }
              options={ANALYSIS_LANGUAGES.map((lang) => ({
                value: lang,
                label: `${LANGUAGE_DESCRIPTORS[lang].label} (${LANGUAGE_DESCRIPTORS[lang].defaultExtension})`,
              }))}
            />
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={isAnalyzing}
            onClick={handleAnalyze}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Analyze Code
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Mode Switcher & Active Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-md border border-[#DCDFD9] bg-white p-1 dark:border-[#292D2A] dark:bg-[#0D100E]"
          role="tablist"
          aria-label="Code input method"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "paste"}
            onClick={() => setInputMode("paste")}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              inputMode === "paste"
                ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste Code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "upload"}
            onClick={() => setInputMode("upload")}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              inputMode === "upload"
                ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Source File
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDFD9] bg-white px-2.5 py-1 font-mono dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#F5F5F5]">
            <FileCode2 className="h-3.5 w-3.5 text-[#4D6B00] dark:text-[#C6F52A]" />
            {fileName || `untitled${descriptor.defaultExtension}`}
          </span>
          <Badge variant={language}>{descriptor.label}</Badge>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-[#FF5C5C]/35 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          {inputMode === "upload" && (
            <FileUploadZone onFileLoaded={handleFileLoaded} />
          )}

          <CodeEditorPanel
            code={code}
            onChange={(next) => {
              setCode(next);
              setUploadedFile(null);
              if (validationError) setValidationError(null);
            }}
            language={language}
            fileName={fileName}
            onFileNameChange={setFileName}
            jumpToTarget={jumpToTarget}
            onLoadSample={() => {
              setCode(descriptor.sampleCode);
              setFileName(descriptor.sampleFileName);
              setUploadedFile(null);
              setValidationError(null);
              setAnalysisResult(null);
              setPersisted(false);
              setPersistenceNotice(null);
            }}
            onClear={() => {
              setCode("");
              setUploadedFile(null);
              setAnalysisResult(null);
              setPersisted(false);
              setPersistenceNotice(null);
            }}
          />
        </div>

        <div className="xl:col-span-5">
          <StaticAnalysisResultsPanel
            result={analysisResult}
            isAnalyzing={isAnalyzing}
            persisted={persisted}
            persistenceNotice={persistenceNotice}
            onSelectFinding={handleSelectFinding}
          />
        </div>
      </div>

      {/* Persisted Recent Static Submissions */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#4D6B00] dark:text-[#C6F52A]" />
            <div>
              <CardTitle>Recent Static Submissions</CardTitle>
              <CardDescription>
                Your saved Phase 3 submissions (protected by Supabase RLS)
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingRecent ? (
            <div className="flex items-center gap-2 py-4 text-xs text-[#6E7470] dark:text-[#A0A5A1]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading recent submissions...
            </div>
          ) : migrationPending ? (
            <p className="rounded-md border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
              Apply Phase 3 Migration 003 (
              <code className="font-mono">
                20261229000001_phase3_code_submissions.sql
              </code>
              ) in your Supabase SQL Editor to persist and list submissions
              here.
            </p>
          ) : recentSubmissions.length === 0 ? (
            <p className="py-4 text-xs text-[#6E7470] dark:text-[#A0A5A1]">
              No static analysis submissions saved yet. Click{" "}
              <strong>Analyze Code</strong> above to run and save your first
              inspection.
            </p>
          ) : (
            <div className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
              {recentSubmissions.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleLoadSavedSubmission(item.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleLoadSavedSubmission(item.id);
                    }
                  }}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs transition-colors hover:bg-[#F6F7F6] px-2 rounded dark:hover:bg-[#121614] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
                    <span className="truncate font-mono font-medium text-[#111512] dark:text-[#F5F5F5]">
                      {item.fileName}
                    </span>
                    <Badge variant={item.detectedLanguage}>
                      {LANGUAGE_DESCRIPTORS[item.detectedLanguage].shortLabel}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-rose-600 dark:text-[#FF7A7A]">
                      {item.errorCount}E
                    </span>
                    <span className="text-amber-600 dark:text-[#FACC15]">
                      {item.warningCount}W
                    </span>
                    <span className="text-[#4D6B00] dark:text-[#C6F52A]">
                      {item.qualityScore ?? "--"}/100
                    </span>
                    <span className="hidden text-[#6E7470] sm:inline">
                      {new Date(item.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete submission ${item.fileName}`}
                      onClick={(e) => handleDeleteSubmission(e, item.id)}
                      className="rounded p-1 text-[#6E7470] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
