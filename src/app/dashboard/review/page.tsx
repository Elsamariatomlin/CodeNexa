"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileCode2,
  FilePlus2,
  MonitorPlay,
  Play,
  Upload,
  ClipboardPaste,
  AlertCircle,
  Loader2,
  History,
  Trash2,
  Eye,
} from "lucide-react";
import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
  PersistedAIFinding,
  PersistedAIReviewDetail,
  PersistedSubmissionDetail,
  PersistedSubmissionSummary,
  StaticAnalysisFinding,
  StaticAnalysisResult,
} from "@/lib/analysis/types";
import { AIReviewFocus } from "@/lib/ai/types";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import {
  EditorDraftSnapshot,
  getDefaultFileName,
  isDraftDirty,
  parseSavedEditorDraft,
  PersistedEditorDraft,
  SAVED_EDITOR_DRAFT_KEY,
} from "@/lib/editor/draftHelpers";
import { buildSandboxedHtmlDocument } from "@/lib/editor/htmlPreview";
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
import {
  AIReviewPanel,
  AIReviewPanelStatus,
} from "@/components/editor/AIReviewPanel";
import {
  HtmlPreviewPanel,
  HtmlPreviewSnapshot,
} from "@/components/editor/HtmlPreviewPanel";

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
  const [loadingSubmissionId, setLoadingSubmissionId] = useState<string | null>(
    null
  );
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(
    null
  );
  const [migrationPending, setMigrationPending] = useState(false);

  // Phase 4: AI Code Review state (strictly separate from static analysis)
  const [resultsTab, setResultsTab] = useState<"static" | "ai" | "preview">(
    "static"
  );
  // HTML Live Preview state (explicit Run HTML / Refresh Preview triggers only)
  const [previewSnapshot, setPreviewSnapshot] =
    useState<HtmlPreviewSnapshot | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewVersionRef = useRef(0);
  const [aiFocus, setAiFocus] = useState<AIReviewFocus>("balanced");
  const [aiConsentGranted, setAiConsentGranted] = useState(false);
  const [aiStatus, setAiStatus] = useState<AIReviewPanelStatus>("idle");
  const [aiReview, setAiReview] = useState<PersistedAIReviewDetail | null>(
    null
  );
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);

  // Local draft & session management (never overwrites saved Supabase submissions)
  const [savedSnapshot, setSavedSnapshot] =
    useState<EditorDraftSnapshot | null>(null);
  const [savedDraftMeta, setSavedDraftMeta] =
    useState<PersistedEditorDraft | null>(null);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "info" | "error";
    message: string;
  } | null>(null);

  // Client-side detail cache + AbortController to eliminate duplicate requests
  const submissionCacheRef = useRef<Map<string, PersistedSubmissionDetail>>(
    new Map()
  );
  const loadAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      loadAbortRef.current?.abort();
      aiAbortRef.current?.abort();
    };
  }, []);

  // Restore saved localStorage draft (or active sessionStorage buffer) on mount
  useEffect(() => {
    try {
      const localSaved = parseSavedEditorDraft(
        localStorage.getItem(SAVED_EDITOR_DRAFT_KEY)
      );
      if (localSaved) {
        setSavedDraftMeta(localSaved);
      }

      const rawSession = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as {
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
        if (localSaved) {
          setSavedSnapshot({
            language: localSaved.language,
            fileName: localSaved.fileName,
            code: localSaved.code,
          });
        }
      } else if (localSaved) {
        setLanguage(localSaved.language);
        setFileName(localSaved.fileName);
        setCode(localSaved.code);
        setSavedSnapshot({
          language: localSaved.language,
          fileName: localSaved.fileName,
          code: localSaved.code,
        });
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
    setPreviewSnapshot(null);
    setPreviewError(null);
    if (nextLang !== "html" && resultsTab === "preview") {
      setResultsTab("static");
    }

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
    setPreviewSnapshot(null);
    setPreviewError(null);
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

      if (payload.persisted && payload.submissionId) {
        setActiveSubmissionId(payload.submissionId);
        // Reset previous AI review state when a fresh static analysis is saved
        aiAbortRef.current?.abort();
        setAiReview(null);
        setAiStatus("idle");
        setAiErrorMessage(null);
        setResultsTab("static");
        // Pre-populate detail cache so viewing this submission is instantaneous
        submissionCacheRef.current.set(payload.submissionId, {
          id: payload.submissionId,
          fileName: payload.analysis.fileName,
          sourceCode: code,
          declaredLanguage: language,
          detectedLanguage: payload.analysis.language,
          languageSource: payload.analysis.languageSource,
          submissionMethod: inputMode,
          analysisStatus: payload.analysis.analysisStatus,
          analyzerEngine: payload.analysis.metadata.engineName,
          engineStatus: payload.analysis.metadata.engineStatus,
          qualityScore: payload.analysis.summary.qualityScore,
          errorCount: payload.analysis.summary.errorCount,
          warningCount: payload.analysis.summary.warningCount,
          infoCount: payload.analysis.summary.infoCount,
          lineCount: payload.analysis.lineCount,
          fileSizeBytes: payload.analysis.fileSizeBytes,
          analysisDurationMs: payload.analysis.durationMs,
          summary: payload.analysis.summary.summaryText,
          createdAt: payload.analyzedAt,
          analyzedAt: payload.analyzedAt,
          findings: payload.analysis.findings,
        });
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

  const applyLoadedSubmission = useCallback(
    (sub: PersistedSubmissionDetail) => {
      setLanguage(sub.detectedLanguage);
      setFileName(sub.fileName);
      setCode(sub.sourceCode);
      setUploadedFile(null);
      setPersisted(true);
      setPersistenceNotice(null);
      setActiveSubmissionId(sub.id);
      setPreviewSnapshot(null);
      setPreviewError(null);
      if (sub.detectedLanguage !== "html") {
        setResultsTab((prev) => (prev === "preview" ? "static" : prev));
      }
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

      // Restore persisted AI review if present (keeping static & AI scores separate)
      aiAbortRef.current?.abort();
      setAiErrorMessage(null);
      if (sub.aiReviewDetail && sub.aiReviewDetail.status === "completed") {
        setAiReview(sub.aiReviewDetail);
        setAiFocus(sub.aiReviewDetail.focus);
        setAiStatus("cached");
      } else if (sub.aiReviewDetail?.status === "pending") {
        setAiReview(null);
        setAiStatus("in_progress");
      } else if (sub.aiReviewDetail?.status === "unavailable") {
        setAiReview(null);
        setAiStatus("unavailable");
      } else if (sub.aiReviewDetail?.status === "failed") {
        setAiReview(null);
        setAiStatus("failed");
        setAiErrorMessage(
          "The previous AI review attempt did not complete. You can retry below."
        );
      } else {
        setAiReview(null);
        setAiStatus("idle");
      }
    },
    []
  );

  const handleLoadSavedSubmission = useCallback(
    async (id: string) => {
      setValidationError(null);

      // Instant hit from in-memory cache (0ms, zero network requests)
      const cached = submissionCacheRef.current.get(id);
      if (cached) {
        loadAbortRef.current?.abort();
        setLoadingSubmissionId(null);
        applyLoadedSubmission(cached);
        return;
      }

      // Prevent duplicate requests for the same submission already loading
      if (loadingSubmissionId === id) return;

      // Cancel any stale in-flight request when user switches selection quickly
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;

      // Immediate visual loading feedback on click
      setLoadingSubmissionId(id);

      try {
        const res = await fetch(`/api/submissions/${id}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setValidationError("Unable to load saved submission.");
          }
          return;
        }
        const data = (await res.json()) as {
          submission?: PersistedSubmissionDetail;
        };
        const sub = data.submission;
        if (!sub || controller.signal.aborted) return;

        submissionCacheRef.current.set(id, sub);
        applyLoadedSubmission(sub);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setValidationError("Unable to load saved submission.");
      } finally {
        if (loadAbortRef.current === controller) {
          setLoadingSubmissionId(null);
        }
      }
    },
    [applyLoadedSubmission, loadingSubmissionId]
  );

  const handleDeleteSubmission = useCallback(
    async (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      try {
        const res = await fetch(`/api/submissions/${id}`, { method: "DELETE" });
        if (res.ok) {
          submissionCacheRef.current.delete(id);
          setRecentSubmissions((prev) => prev.filter((item) => item.id !== id));
          if (activeSubmissionId === id) {
            setActiveSubmissionId(null);
          }
        }
      } catch {
        // Ignore transient error
      }
    },
    [activeSubmissionId]
  );

  const handleSelectFinding = useCallback((finding: StaticAnalysisFinding) => {
    setJumpToTarget({
      line: finding.line,
      column: finding.column,
      nonce: Date.now(),
    });
  }, []);

  const handleSelectAiFinding = useCallback((finding: PersistedAIFinding) => {
    setJumpToTarget({
      line: finding.line,
      column: 1,
      nonce: Date.now(),
    });
  }, []);

  const handleRunAiReview = useCallback(
    async (forceRefresh: boolean) => {
      if (!activeSubmissionId || !aiConsentGranted) return;

      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setResultsTab("ai");
      setAiStatus("loading");
      setAiErrorMessage(null);

      try {
        const response = await fetch(
          `/api/submissions/${activeSubmissionId}/ai-review`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              consentGranted: true,
              consentVersion: "2026-12-v1",
              focus: aiFocus,
              forceRefresh,
            }),
          }
        );

        const payload = (await response.json()) as {
          aiReviewId?: string;
          cached?: boolean;
          fallback?: boolean;
          error?: string;
          message?: string;
          aiReview?: {
            status: "completed";
            provider: string;
            model: string;
            focus: AIReviewFocus;
            summary: string;
            qualityScore: number;
            findings: PersistedAIFinding[];
            findingCount: number;
            deduplicatedCount: number;
            truncated: boolean;
            redactedSecretCount: number;
            inputTokens: number | null;
            outputTokens: number | null;
            durationMs: number;
            reviewedAt: string;
          };
        };

        if (controller.signal.aborted) return;

        if (response.status === 409) {
          setAiStatus("in_progress");
          setAiErrorMessage(
            payload.message || "An AI review is already running for this submission."
          );
          return;
        }

        if (response.status === 503) {
          setAiStatus("unavailable");
          setAiErrorMessage(
            payload.message ||
              "AI review is not configured yet. Static analysis remains fully available."
          );
          return;
        }

        if (!response.ok || !payload.aiReview) {
          setAiStatus("failed");
          setAiErrorMessage(
            payload.message ||
              "AI review failed or timed out. Static analysis results remain intact."
          );
          return;
        }

        const detail: PersistedAIReviewDetail = {
          id: payload.aiReviewId ?? activeSubmissionId,
          status: "completed",
          focus: payload.aiReview.focus,
          provider: payload.aiReview.provider,
          model: payload.aiReview.model,
          summary: payload.aiReview.summary,
          qualityScore: payload.aiReview.qualityScore,
          findings: payload.aiReview.findings,
          findingCount: payload.aiReview.findings.length,
          deduplicatedCount: payload.aiReview.deduplicatedCount,
          truncated: payload.aiReview.truncated,
          redactedSecretCount: payload.aiReview.redactedSecretCount,
          inputTokens: payload.aiReview.inputTokens,
          outputTokens: payload.aiReview.outputTokens,
          durationMs: payload.aiReview.durationMs,
          errorCode: null,
          consentGrantedAt: new Date().toISOString(),
          consentVersion: "2026-12-v1",
          reviewedAt: payload.aiReview.reviewedAt,
        };

        setAiReview(detail);
        setAiStatus(payload.cached ? "cached" : "completed");

        const cachedSub = submissionCacheRef.current.get(activeSubmissionId);
        if (cachedSub) {
          submissionCacheRef.current.set(activeSubmissionId, {
            ...cachedSub,
            aiReview: {
              id: detail.id,
              status: detail.status,
              focus: detail.focus,
              provider: detail.provider,
              model: detail.model,
              qualityScore: detail.qualityScore,
              findingCount: detail.findingCount,
              reviewedAt: detail.reviewedAt,
            },
            aiReviewDetail: detail,
          });
        }
        fetchRecentSubmissions();
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setAiStatus("failed");
        setAiErrorMessage(
          "Network error while contacting the AI review service. Static analysis remains intact."
        );
      }
    },
    [activeSubmissionId, aiConsentGranted, aiFocus, fetchRecentSubmissions]
  );

  const descriptor = LANGUAGE_DESCRIPTORS[language];
  const isDirty = isDraftDirty({ language, fileName, code }, savedSnapshot);

  const performNewSession = useCallback(() => {
    aiAbortRef.current?.abort();
    const freshFileName = getDefaultFileName(language);
    setCode("");
    setFileName(freshFileName);
    setUploadedFile(null);
    setValidationError(null);
    setAnalysisResult(null);
    setPersisted(false);
    setPersistenceNotice(null);
    setActiveSubmissionId(null);
    setAiReview(null);
    setAiStatus("idle");
    setAiErrorMessage(null);
    setResultsTab("static");
    setPreviewSnapshot(null);
    setPreviewError(null);
    setSavedSnapshot({ language, fileName: freshFileName, code: "" });
    setConfirmNewOpen(false);
    setToast({
      type: "info",
      message: `Started a fresh ${descriptor.label} session (${freshFileName}).`,
    });
  }, [language, descriptor.label]);

  const handleRequestNewSession = useCallback(() => {
    if (isDirty && code.trim().length > 0) {
      setConfirmNewOpen(true);
      return;
    }
    performNewSession();
  }, [isDirty, code, performNewSession]);

  const handleSaveDraft = useCallback(() => {
    const savedAt = new Date().toISOString();
    const draft: PersistedEditorDraft = {
      language,
      fileName: fileName.trim() || getDefaultFileName(language),
      code,
      savedAt,
    };
    try {
      localStorage.setItem(SAVED_EDITOR_DRAFT_KEY, JSON.stringify(draft));
      setSavedDraftMeta(draft);
      setSavedSnapshot({
        language: draft.language,
        fileName: draft.fileName,
        code: draft.code,
      });
      setToast({
        type: "success",
        message: `Saved local draft "${draft.fileName}". Existing Supabase reviews are unchanged.`,
      });
    } catch {
      setToast({
        type: "error",
        message: "Unable to save draft to browser storage.",
      });
    }
  }, [language, fileName, code]);

  const handleRestoreDraft = useCallback(() => {
    try {
      const stored = parseSavedEditorDraft(
        localStorage.getItem(SAVED_EDITOR_DRAFT_KEY)
      );
      if (!stored) {
        setToast({ type: "info", message: "No saved local draft found." });
        return;
      }
      setLanguage(stored.language);
      setFileName(stored.fileName);
      setCode(stored.code);
      setUploadedFile(null);
      setValidationError(null);
      setSavedDraftMeta(stored);
      setSavedSnapshot({
        language: stored.language,
        fileName: stored.fileName,
        code: stored.code,
      });
      setToast({
        type: "info",
        message: `Restored saved draft "${stored.fileName}".`,
      });
    } catch {
      setToast({
        type: "error",
        message: "Unable to restore saved draft from browser storage.",
      });
    }
  }, []);

  const handleFileRenamed = useCallback((nextName: string) => {
    setFileName(nextName);
    setToast({
      type: "info",
      message: `Renamed editor file to "${nextName}". Save draft to keep this change.`,
    });
  }, []);

  const handleRunHtmlPreview = useCallback(() => {
    if (language !== "html") return;
    setResultsTab("preview");
    const built = buildSandboxedHtmlDocument(code);
    if (!built.ok) {
      setPreviewError(built.message);
      setPreviewSnapshot(null);
      return;
    }
    previewVersionRef.current += 1;
    setPreviewError(null);
    setPreviewSnapshot({
      srcDoc: built.srcDoc,
      version: previewVersionRef.current,
      ranAt: new Date().toISOString(),
      fileName: fileName.trim() || getDefaultFileName("html"),
    });
  }, [language, code, fileName]);

  const handleClearHtmlPreview = useCallback(() => {
    setPreviewSnapshot(null);
    setPreviewError(null);
  }, []);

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

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            disabled={isAnalyzing}
            onClick={handleRequestNewSession}
            title="Start a fresh code editing session"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New
          </Button>

          <div className="w-48">
            <Select
              id="review-language-select"
              name="language"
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

          {language === "html" && (
            <Button
              variant="primary"
              size="md"
              onClick={handleRunHtmlPreview}
              title="Render current HTML, CSS, and client-side JS in a sandboxed Live Preview"
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              Run HTML
            </Button>
          )}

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

      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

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
            onFileNameChange={handleFileRenamed}
            onSaveDraft={handleSaveDraft}
            onRestoreDraft={savedDraftMeta ? handleRestoreDraft : undefined}
            isDirty={isDirty}
            hasSavedDraft={Boolean(savedDraftMeta)}
            lastSavedAt={savedDraftMeta?.savedAt ?? null}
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
              setPreviewSnapshot(null);
              setPreviewError(null);
            }}
          />
        </div>

        <div className="space-y-3 xl:col-span-5">
          {/* Segmented Static / AI / HTML Live Preview Source Switcher */}
          <div
            className="flex items-center gap-1 rounded-md border border-[#DCDFD9] bg-white p-1 dark:border-[#292D2A] dark:bg-[#0D100E]"
            role="tablist"
            aria-label="Analysis results and preview source"
          >
            <button
              type="button"
              role="tab"
              aria-selected={resultsTab === "static"}
              onClick={() => setResultsTab("static")}
              className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                resultsTab === "static"
                  ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                  : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
              }`}
            >
              Static Analysis
              {analysisResult ? ` (${analysisResult.summary.qualityScore}/100)` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={resultsTab === "ai"}
              onClick={() => setResultsTab("ai")}
              className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                resultsTab === "ai"
                  ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                  : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
              }`}
            >
              AI Review
              {aiReview && aiReview.qualityScore !== null
                ? ` (${aiReview.qualityScore}/100)`
                : ""}
            </button>
            {language === "html" && (
              <button
                type="button"
                role="tab"
                aria-selected={resultsTab === "preview"}
                onClick={() => setResultsTab("preview")}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  resultsTab === "preview"
                    ? "bg-[#C6F52A] font-semibold text-[#080A09]"
                    : "text-[#5E645F] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
                }`}
              >
                Live Preview
              </button>
            )}
          </div>

          {resultsTab === "static" ? (
            <StaticAnalysisResultsPanel
              result={analysisResult}
              isAnalyzing={isAnalyzing}
              isLoadingSaved={Boolean(loadingSubmissionId)}
              persisted={persisted}
              persistenceNotice={persistenceNotice}
              onSelectFinding={handleSelectFinding}
            />
          ) : resultsTab === "ai" ? (
            <AIReviewPanel
              submissionId={activeSubmissionId}
              status={aiStatus}
              review={aiReview}
              errorMessage={aiErrorMessage}
              focus={aiFocus}
              onFocusChange={setAiFocus}
              consentGranted={aiConsentGranted}
              onConsentChange={setAiConsentGranted}
              onRunReview={handleRunAiReview}
              onSelectFinding={handleSelectAiFinding}
            />
          ) : (
            <HtmlPreviewPanel
              snapshot={previewSnapshot}
              errorMessage={previewError}
              onRefresh={handleRunHtmlPreview}
              onClear={handleClearHtmlPreview}
            />
          )}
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
              {recentSubmissions.map((item) => {
                const isItemLoading = loadingSubmissionId === item.id;
                const isActive = activeSubmissionId === item.id;
                return (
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
                    className={`flex flex-wrap items-center justify-between gap-3 rounded px-2 py-2.5 text-xs transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#EBF7B8]/40 dark:bg-[#C6F52A]/[0.06]"
                        : "hover:bg-[#F6F7F6] dark:hover:bg-[#121614]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
                      <span className="truncate font-mono font-medium text-[#111512] dark:text-[#F5F5F5]">
                        {item.fileName}
                      </span>
                      <Badge variant={item.detectedLanguage}>
                        {LANGUAGE_DESCRIPTORS[item.detectedLanguage].shortLabel}
                      </Badge>
                      {item.aiReview?.status === "completed" && (
                        <Badge variant="primary">AI</Badge>
                      )}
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
                        disabled={isItemLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoadSavedSubmission(item.id);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[#D4D8D5] bg-white px-2 py-1 font-sans text-[11px] font-medium text-[#181C19] transition-colors hover:bg-[#ECEEEC] disabled:opacity-70 dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:hover:bg-[#141816] cursor-pointer"
                      >
                        {isItemLoading ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
                            Loading...
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" />
                            View
                          </>
                        )}
                      </button>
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
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirm Discard Dialog for New Session */}
      <Modal
        open={confirmNewOpen}
        onClose={() => setConfirmNewOpen(false)}
        title="Start a new editing session?"
        description="Your current editor buffer has unsaved changes. Starting a new session will clear the editor without affecting any previously saved Supabase submissions or AI reviews."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmNewOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={performNewSession}
            >
              Discard &amp; Start New
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#5E645F] dark:text-[#A0A5A1]">
          Discard unsaved edits in{" "}
          <span className="font-mono font-semibold text-[#111512] dark:text-[#F5F5F5]">
            {fileName || getDefaultFileName(language)}
          </span>{" "}
          and reset to{" "}
          <span className="font-mono text-[#4D6B00] dark:text-[#C6F52A]">
            {getDefaultFileName(language)}
          </span>
          ?
        </p>
      </Modal>
    </div>
  );
}
