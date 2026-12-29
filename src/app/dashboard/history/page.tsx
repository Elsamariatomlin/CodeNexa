"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  AnalysisLanguage,
  AnalysisStatus,
  PersistedAIReviewDetail,
  PersistedSubmissionDetail,
  PersistedSubmissionSummary,
} from "@/lib/analysis/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import {
  ReviewAiFilter,
  ReviewFilters,
  ReviewSortOption,
} from "@/components/reviews/ReviewFilters";
import { ReviewTable } from "@/components/reviews/ReviewTable";
import { ReviewDetailModal } from "@/components/reviews/ReviewDetailModal";

const PAGE_SIZE = 10;

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export default function ReviewHistoryPage() {
  const [submissions, setSubmissions] = useState<PersistedSubmissionSummary[]>(
    []
  );
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState<
    "all" | AnalysisLanguage
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AnalysisStatus>(
    "all"
  );
  const [aiFilter, setAiFilter] = useState<ReviewAiFilter>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<ReviewSortOption>("newest");
  const [page, setPage] = useState(1);

  // Modal & detail loading state
  const [viewingSummary, setViewingSummary] =
    useState<PersistedSubmissionSummary | null>(null);
  const [viewingDetail, setViewingDetail] =
    useState<PersistedSubmissionDetail | null>(null);
  const [loadingSubmissionId, setLoadingSubmissionId] = useState<string | null>(
    null
  );
  const [detailError, setDetailError] = useState<string | null>(null);

  // Delete state
  const [deletingSubmission, setDeletingSubmission] =
    useState<PersistedSubmissionSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "info" | "error";
    message: string;
  } | null>(null);

  // Client-side detail cache + AbortController to avoid duplicate requests and races
  const detailCacheRef = useRef<Map<string, PersistedSubmissionDetail>>(
    new Map()
  );
  const detailAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
    };
  }, []);

  const fetchSubmissions = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingList(true);
      setListError(null);

      const params = new URLSearchParams();
      params.set("limit", String(PAGE_SIZE));
      params.set("page", String(page));
      params.set("sort", sortBy);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (languageFilter !== "all") params.set("language", languageFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);

      try {
        const response = await fetch(`/api/submissions?${params.toString()}`, {
          cache: "no-store",
          signal,
        });
        const payload = (await response.json()) as {
          submissions?: PersistedSubmissionSummary[];
          pagination?: PaginationMeta;
          migrationPending?: boolean;
          message?: string;
        };

        if (!response.ok) {
          if (!signal?.aborted) {
            setListError(
              payload.message || "Unable to load your saved code reviews."
            );
          }
          return;
        }

        if (!signal?.aborted) {
          setSubmissions(payload.submissions ?? []);
          setMigrationPending(Boolean(payload.migrationPending));
          if (payload.pagination) {
            setPagination(payload.pagination);
          } else {
            const total = payload.submissions?.length ?? 0;
            setPagination({
              page,
              limit: PAGE_SIZE,
              total,
              totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
            });
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setListError(
          "Network error while loading your saved code reviews. Please try again."
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoadingList(false);
        }
      }
    },
    [page, sortBy, debouncedSearch, languageFilter, statusFilter, dateFrom, dateTo]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchSubmissions(controller.signal);
    return () => controller.abort();
  }, [fetchSubmissions]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    languageFilter !== "all" ||
    statusFilter !== "all" ||
    aiFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    sortBy !== "newest";

  const visibleSubmissions = useMemo(() => {
    if (aiFilter === "all") return submissions;
    if (aiFilter === "with_ai") {
      return submissions.filter((s) => s.aiReview?.status === "completed");
    }
    return submissions.filter((s) => s.aiReview?.status !== "completed");
  }, [submissions, aiFilter]);

  const loadSubmissionDetail = useCallback(
    async (submission: PersistedSubmissionSummary, forceRefresh = false) => {
      setViewingSummary(submission);
      setDetailError(null);

      // Instant hit from in-memory cache (0ms, zero network requests)
      if (!forceRefresh) {
        const cached = detailCacheRef.current.get(submission.id);
        if (cached) {
          detailAbortRef.current?.abort();
          setLoadingSubmissionId(null);
          setViewingDetail(cached);
          return;
        }
      }

      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      setViewingDetail(null);
      setLoadingSubmissionId(submission.id);

      try {
        const response = await fetch(`/api/submissions/${submission.id}`, {
          signal: controller.signal,
        });
        const payload = (await response.json()) as {
          submission?: PersistedSubmissionDetail;
          message?: string;
        };

        if (!response.ok || !payload.submission) {
          if (!controller.signal.aborted) {
            setDetailError(
              payload.message || "Unable to retrieve submission details."
            );
          }
          return;
        }

        if (controller.signal.aborted) return;

        detailCacheRef.current.set(submission.id, payload.submission);
        setViewingDetail(payload.submission);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setDetailError(
          "Network error while loading submission details. Please retry."
        );
      } finally {
        if (detailAbortRef.current === controller) {
          setLoadingSubmissionId(null);
        }
      }
    },
    []
  );

  const handleViewSubmission = useCallback(
    (submission: PersistedSubmissionSummary) => {
      loadSubmissionDetail(submission, false);
    },
    [loadSubmissionDetail]
  );

  const handleRetryDetail = useCallback(() => {
    if (viewingSummary) {
      loadSubmissionDetail(viewingSummary, true);
    }
  }, [loadSubmissionDetail, viewingSummary]);

  const handleCloseView = useCallback(() => {
    detailAbortRef.current?.abort();
    setLoadingSubmissionId(null);
    setViewingSummary(null);
    setViewingDetail(null);
    setDetailError(null);
  }, []);

  const handleRequestDelete = useCallback(
    (submission: PersistedSubmissionSummary) => {
      setDeletingSubmission(submission);
    },
    []
  );

  const handleAiReviewUpdated = useCallback(
    (submissionId: string, aiReview: PersistedAIReviewDetail) => {
      const summary = {
        id: aiReview.id,
        status: aiReview.status,
        focus: aiReview.focus,
        provider: aiReview.provider,
        model: aiReview.model,
        qualityScore: aiReview.qualityScore,
        findingCount: aiReview.findingCount,
        reviewedAt: aiReview.reviewedAt,
      };
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === submissionId ? { ...item, aiReview: summary } : item
        )
      );
      setViewingDetail((prev) =>
        prev && prev.id === submissionId
          ? { ...prev, aiReview: summary, aiReviewDetail: aiReview }
          : prev
      );
      const cached = detailCacheRef.current.get(submissionId);
      if (cached) {
        detailCacheRef.current.set(submissionId, {
          ...cached,
          aiReview: summary,
          aiReviewDetail: aiReview,
        });
      }
    },
    []
  );

  const handleConfirmDelete = async () => {
    if (!deletingSubmission || isDeleting) return;

    const target = deletingSubmission;
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/submissions/${target.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        deleted?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.deleted) {
        setToast({
          type: "error",
          message:
            payload.message ||
            `Could not delete "${target.fileName}". Please try again.`,
        });
        return;
      }

      detailCacheRef.current.delete(target.id);
      setSubmissions((prev) => prev.filter((item) => item.id !== target.id));
      setPagination((prev) => ({
        ...prev,
        total: Math.max(0, prev.total - 1),
      }));
      if (viewingSummary?.id === target.id) {
        handleCloseView();
      }
      setToast({
        type: "success",
        message: `Deleted "${target.fileName}" from your Supabase review history.`,
      });
      setDeletingSubmission(null);
    } catch {
      setToast({
        type: "error",
        message: "Network error while deleting submission. Please try again.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setLanguageFilter("all");
    setStatusFilter("all");
    setAiFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortBy("newest");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
              Code Review History
            </h2>
            <Badge variant="default">
              {visibleSubmissions.length} shown · {pagination.total} total
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Search, filter by language/status/date, and inspect both Static
            Analysis and AI Review reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchSubmissions()}
            disabled={isLoadingList}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingList ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Link href="/dashboard/review" prefetch={false}>
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              New Code Review
            </Button>
          </Link>
        </div>
      </div>

      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {migrationPending && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10 dark:text-[#FACC15]">
          The <code className="font-mono">code_submissions</code> table is not
          yet available in Supabase. Apply Phase 3 Migration 003 to enable
          persisted review history.
        </div>
      )}

      {listError && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center dark:border-[#FF5C5C]/30 dark:bg-[#FF5C5C]/10">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D] dark:text-[#FF7A7A]" />
            <p className="text-xs text-rose-900 dark:text-[#FF7A7A]">
              {listError}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchSubmissions()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Search & Filters */}
      <ReviewFilters
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        languageFilter={languageFilter}
        onLanguageChange={(val) => {
          setLanguageFilter(val);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatusChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        aiFilter={aiFilter}
        onAiFilterChange={setAiFilter}
        dateFrom={dateFrom}
        onDateFromChange={(val) => {
          setDateFrom(val);
          setPage(1);
        }}
        dateTo={dateTo}
        onDateToChange={(val) => {
          setDateTo(val);
          setPage(1);
        }}
        sortBy={sortBy}
        onSortChange={(val) => {
          setSortBy(val);
          setPage(1);
        }}
        onResetFilters={handleResetFilters}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Submissions Table or Loading State */}
      {isLoadingList && submissions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#DCDFD9] bg-white px-6 py-16 text-center dark:border-[#292D2A] dark:bg-[#0D100E]">
          <Loader2 className="h-6 w-6 animate-spin text-[#4D6B00] dark:text-[#C6F52A]" />
          <p className="mt-3 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
            Loading your saved code reviews...
          </p>
          <p className="mt-1 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
            Fetching your authenticated submissions from Supabase.
          </p>
        </div>
      ) : (
        <ReviewTable
          submissions={visibleSubmissions}
          loadingSubmissionId={loadingSubmissionId}
          hasActiveFilters={hasActiveFilters}
          onView={handleViewSubmission}
          onRequestDelete={handleRequestDelete}
        />
      )}

      {/* Server-Backed Pagination Controls */}
      {pagination.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCDFD9] bg-white px-4 py-3 text-xs dark:border-[#292D2A] dark:bg-[#0D100E]">
          <span className="font-mono text-[#5E645F] dark:text-[#A0A5A1]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
            total submissions)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || isLoadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                pagination.page >= pagination.totalPages || isLoadingList
              }
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* View Detail Modal (backed by GET /api/submissions/[id]) */}
      <ReviewDetailModal
        submissionSummary={viewingSummary}
        submissionDetail={viewingDetail}
        isLoading={Boolean(loadingSubmissionId)}
        error={detailError}
        onRetry={handleRetryDetail}
        onAiReviewUpdated={handleAiReviewUpdated}
        onClose={handleCloseView}
      />

      {/* Delete Confirmation Modal (backed by DELETE /api/submissions/[id]) */}
      <Modal
        open={Boolean(deletingSubmission)}
        onClose={() => {
          if (!isDeleting) setDeletingSubmission(null);
        }}
        title="Delete saved review?"
        description="This permanently removes the submission and its static & AI review reports from your account."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingSubmission(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete Review"
              )}
            </Button>
          </>
        }
      >
        {deletingSubmission && (
          <p className="text-sm text-[#5E645F] dark:text-[#A0A5A1]">
            Are you sure you want to permanently delete{" "}
            <span className="font-mono font-semibold text-[#111512] dark:text-[#F5F5F5]">
              {deletingSubmission.fileName}
            </span>
            ? This action cannot be undone.
          </p>
        )}
      </Modal>
    </div>
  );
}
