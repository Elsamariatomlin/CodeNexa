"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, RotateCcw } from "lucide-react";
import { MOCK_REVIEWS } from "@/data/mockData";
import { CodeReview, ReviewStatus, SupportedLanguage } from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import {
  ReviewFilters,
  ReviewSortOption,
} from "@/components/reviews/ReviewFilters";
import { ReviewTable } from "@/components/reviews/ReviewTable";
import { ReviewDetailModal } from "@/components/reviews/ReviewDetailModal";

export default function ReviewHistoryPage() {
  const [reviews, setReviews] = useState<CodeReview[]>(MOCK_REVIEWS);
  const [searchQuery, setSearchQuery] = useState("");
  const [languageFilter, setLanguageFilter] = useState<
    "all" | SupportedLanguage
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [sortBy, setSortBy] = useState<ReviewSortOption>("newest");

  const [viewingReview, setViewingReview] = useState<CodeReview | null>(null);
  const [deletingReview, setDeletingReview] = useState<CodeReview | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    languageFilter !== "all" ||
    statusFilter !== "all" ||
    sortBy !== "newest";

  const filteredReviews = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = reviews.filter((rev) => {
      if (languageFilter !== "all" && rev.language !== languageFilter) {
        return false;
      }
      if (statusFilter !== "all" && rev.status !== statusFilter) {
        return false;
      }
      if (query) {
        const haystack =
          `${rev.fileName} ${rev.title} ${rev.summary} ${rev.language}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "score_desc":
          return b.qualityScore - a.qualityScore;
        case "score_asc":
          return a.qualityScore - b.qualityScore;
        case "issues_desc":
          return b.issuesCount - a.issuesCount;
        case "newest":
        default:
          return b.reviewedAt.localeCompare(a.reviewedAt);
      }
    });
  }, [reviews, searchQuery, languageFilter, statusFilter, sortBy]);

  const handleConfirmDelete = () => {
    if (!deletingReview) return;
    setReviews((prev) => prev.filter((item) => item.id !== deletingReview.id));
    setToastMessage(
      `Removed "${deletingReview.fileName}" from local preview history.`
    );
    setDeletingReview(null);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setLanguageFilter("all");
    setStatusFilter("all");
    setSortBy("newest");
  };

  const handleRestoreMockData = () => {
    setReviews(MOCK_REVIEWS);
    setToastMessage("Restored all sample mock review records.");
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
              Code Review Records
            </h2>
            <Badge variant="default">
              {filteredReviews.length} of {reviews.length}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Search, filter, inspect, or remove sample code review reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reviews.length < MOCK_REVIEWS.length && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRestoreMockData}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Mock Data
            </Button>
          )}
          <Link href="/dashboard/review">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              New Code Review
            </Button>
          </Link>
        </div>
      </div>

      {toastMessage && (
        <Toast
          type="info"
          message={toastMessage}
          onDismiss={() => setToastMessage(null)}
        />
      )}

      {/* Search & Filters */}
      <ReviewFilters
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        languageFilter={languageFilter}
        onLanguageChange={setLanguageFilter}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onResetFilters={handleResetFilters}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Responsive Table / Cards */}
      <ReviewTable
        reviews={filteredReviews}
        onView={(rev) => setViewingReview(rev)}
        onRequestDelete={(rev) => setDeletingReview(rev)}
      />

      {/* View Detail Modal */}
      <ReviewDetailModal
        review={viewingReview}
        onClose={() => setViewingReview(null)}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingReview)}
        onClose={() => setDeletingReview(null)}
        title="Delete review record?"
        description="This action removes the mock record from your current session view."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingReview(null)}
            >
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDelete}>
              Delete Review
            </Button>
          </>
        }
      >
        {deletingReview && (
          <p className="text-sm text-[#5E645F] dark:text-[#A0A5A1]">
            Are you sure you want to delete the review for{" "}
            <span className="font-mono font-semibold text-[#111512] dark:text-[#F5F5F5]">
              {deletingReview.fileName}
            </span>
            ? You can restore sample records anytime.
          </p>
        )}
      </Modal>
    </div>
  );
}
